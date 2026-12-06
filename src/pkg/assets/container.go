package assets

import (
	"bytes"
	"crypto/sha256"
	"encoding/binary"
	"errors"
	"fmt"
	"io"

	"github.com/klauspost/compress/zstd"
	"golast/deps/contracts"
)

const (
	containerVersion = contracts.GLXVersion
	headerSize       = contracts.GLXHeaderSize
	maxContainerSize = contracts.MaxGLXPayloadSize
)

var containerMagic = contracts.GLXMagic()

type Kind = contracts.GLXKind

const (
	Model    Kind = contracts.GLXKindModel
	Place    Kind = contracts.GLXKindPlace
	XMLModel Kind = contracts.GLXKindXMLModel
)

type Container struct {
	Kind    Kind
	Payload []byte
}

func Pack(kind Kind, payload []byte) ([]byte, error) {
	if !validKind(kind) {
		return nil, errors.New("unknown GLX container kind")
	}
	if len(payload) > maxContainerSize {
		return nil, fmt.Errorf("container payload exceeds %d bytes", maxContainerSize)
	}

	var compressed bytes.Buffer
	encoder, err := zstd.NewWriter(&compressed, zstd.WithEncoderCRC(true))
	if err != nil {
		return nil, fmt.Errorf("create zstd encoder: %w", err)
	}
	if _, err := encoder.Write(payload); err != nil {
		encoder.Close()
		return nil, fmt.Errorf("compress GLX payload: %w", err)
	}
	if err := encoder.Close(); err != nil {
		return nil, fmt.Errorf("finish GLX compression: %w", err)
	}
	if compressed.Len() > maxContainerSize {
		return nil, fmt.Errorf("compressed container exceeds %d bytes", maxContainerSize)
	}

	result := make([]byte, headerSize+compressed.Len())
	copy(result[:8], containerMagic[:])
	binary.LittleEndian.PutUint16(result[8:10], containerVersion)
	result[10] = byte(kind)
	result[11] = 1
	binary.LittleEndian.PutUint64(result[12:20], uint64(len(payload)))
	binary.LittleEndian.PutUint64(result[20:28], uint64(compressed.Len()))
	digest := sha256.Sum256(payload)
	copy(result[28:60], digest[:])
	copy(result[headerSize:], compressed.Bytes())
	return result, nil
}

func Unpack(data []byte) (Container, error) {
	if len(data) < headerSize {
		return Container{}, errors.New("GLX container header is incomplete")
	}
	if !bytes.Equal(data[:8], containerMagic[:]) {
		return Container{}, errors.New("invalid GLX container magic")
	}
	if version := binary.LittleEndian.Uint16(data[8:10]); version != containerVersion {
		return Container{}, fmt.Errorf("unsupported GLX container version %d", version)
	}
	kind := Kind(data[10])
	if !validKind(kind) {
		return Container{}, errors.New("unknown GLX container kind")
	}
	if data[11] != 1 {
		return Container{}, fmt.Errorf("unsupported GLX compression codec %d", data[11])
	}

	rawSize := binary.LittleEndian.Uint64(data[12:20])
	compressedSize := binary.LittleEndian.Uint64(data[20:28])
	if rawSize > maxContainerSize || compressedSize > maxContainerSize {
		return Container{}, errors.New("GLX container exceeds the 256 MiB size limit")
	}
	if compressedSize != uint64(len(data)-headerSize) {
		return Container{}, errors.New("GLX container compressed length does not match its header")
	}

	decoder, err := zstd.NewReader(
		bytes.NewReader(data[headerSize:]),
		zstd.WithDecoderMaxMemory(maxContainerSize),
	)
	if err != nil {
		return Container{}, fmt.Errorf("create zstd decoder: %w", err)
	}
	payload, readErr := io.ReadAll(io.LimitReader(decoder, int64(rawSize)+1))
	decoder.Close()
	if readErr != nil {
		return Container{}, fmt.Errorf("decompress GLX payload: %w", readErr)
	}
	if uint64(len(payload)) != rawSize {
		return Container{}, errors.New("GLX container uncompressed length does not match its header")
	}
	digest := sha256.Sum256(payload)
	if !bytes.Equal(data[28:60], digest[:]) {
		return Container{}, errors.New("GLX container checksum mismatch")
	}
	return Container{Kind: kind, Payload: payload}, nil
}

func validKind(kind Kind) bool {
	return contracts.IsValidGLXKind(kind)
}
