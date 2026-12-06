package network

import (
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"net"

	"github.com/xtaci/kcp-go/v5"
)

func ListenKCP(address string) (*kcp.Listener, error) {
	listener, err := kcp.ListenWithOptions(address, nil, 10, 3)
	if err != nil {
		return nil, fmt.Errorf("listen for KCP sessions: %w", err)
	}
	return listener, nil
}

func DialKCP(address string) (*kcp.UDPSession, error) {
	session, err := kcp.DialWithOptions(address, nil, 10, 3)
	if err != nil {
		return nil, fmt.Errorf("dial KCP server: %w", err)
	}
	return session, nil
}

func WriteKCPFrame(connection net.Conn, data []byte) error {
	if connection == nil {
		return errors.New("KCP connection is nil")
	}
	if len(data) == 0 || len(data) > MaxSnapshotBytes {
		return errors.New("KCP frame size is invalid")
	}
	var header [4]byte
	binary.BigEndian.PutUint32(header[:], uint32(len(data)))
	if err := writeAll(connection, header[:]); err != nil {
		return fmt.Errorf("write KCP frame header: %w", err)
	}
	if err := writeAll(connection, data); err != nil {
		return fmt.Errorf("write KCP frame payload: %w", err)
	}
	return nil
}

func ReadKCPFrame(connection net.Conn) ([]byte, error) {
	if connection == nil {
		return nil, errors.New("KCP connection is nil")
	}
	var header [4]byte
	if _, err := io.ReadFull(connection, header[:]); err != nil {
		return nil, fmt.Errorf("read KCP frame header: %w", err)
	}
	size := binary.BigEndian.Uint32(header[:])
	if size == 0 || size > MaxSnapshotBytes {
		return nil, fmt.Errorf("KCP frame size %d is invalid", size)
	}
	data := make([]byte, int(size))
	if _, err := io.ReadFull(connection, data); err != nil {
		return nil, fmt.Errorf("read KCP frame payload: %w", err)
	}
	return data, nil
}

func writeAll(writer io.Writer, data []byte) error {
	for len(data) > 0 {
		written, err := writer.Write(data)
		if err != nil {
			return err
		}
		if written == 0 {
			return io.ErrShortWrite
		}
		data = data[written:]
	}
	return nil
}
