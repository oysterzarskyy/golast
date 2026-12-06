package network

import (
	"errors"
	"fmt"
	"sync"
	"time"

	"github.com/fxamacker/cbor/v2"
	"github.com/mitchellh/copystructure"
	"github.com/vmihailenco/msgpack/v5"
	"golast/deps/contracts"
)

type Codec string

const (
	CodecCBOR    Codec = "cbor"
	CodecMsgpack Codec = "msgpack"
	MaxSnapshotBytes     = contracts.MaxSnapshotBytes
)

var (
	cborSnapshotMagic    = contracts.SnapshotMagic(contracts.SnapshotCodecCBOR)
	msgpackSnapshotMagic = contracts.SnapshotMagic(contracts.SnapshotCodecMessagePack)
)

type Snapshot struct {
	Sequence uint64    `cbor:"sequence" msgpack:"sequence"`
	Created  time.Time `cbor:"created" msgpack:"created"`
	Codec    Codec     `cbor:"codec" msgpack:"codec"`
	State    []byte    `cbor:"state" msgpack:"state"`
}

func EncodeSnapshot(sequence uint64, state interface{}, codec Codec) ([]byte, error) {
	copyOfState, err := copystructure.Copy(state)
	if err != nil {
		return nil, fmt.Errorf("copy state snapshot: %w", err)
	}
	var encodedState []byte
	switch codec {
	case CodecCBOR:
		encodedState, err = cbor.Marshal(copyOfState)
	case CodecMsgpack:
		encodedState, err = msgpack.Marshal(copyOfState)
	default:
		return nil, fmt.Errorf("unsupported snapshot codec %q", codec)
	}
	if err != nil {
		return nil, fmt.Errorf("encode snapshot state: %w", err)
	}
	snapshot := Snapshot{
		Sequence: sequence,
		Created:  time.Now().UTC(),
		Codec:    codec,
		State:    encodedState,
	}
	var result []byte
	switch codec {
	case CodecCBOR:
		result, err = cbor.Marshal(snapshot)
	case CodecMsgpack:
		result, err = msgpack.Marshal(snapshot)
	}
	if err != nil {
		return nil, fmt.Errorf("encode snapshot envelope: %w", err)
	}
	switch codec {
	case CodecCBOR:
		result = append(cborSnapshotMagic, result...)
	case CodecMsgpack:
		result = append(msgpackSnapshotMagic, result...)
	}
	if len(result) > MaxSnapshotBytes {
		return nil, errors.New("snapshot exceeds the 16 MiB limit")
	}
	return result, nil
}

func DecodeSnapshot(data []byte, destination interface{}) (Snapshot, error) {
	if len(data) <= len(cborSnapshotMagic) || len(data) > MaxSnapshotBytes {
		return Snapshot{}, errors.New("snapshot size is invalid")
	}
	var snapshot Snapshot
	switch {
	case string(data[:len(cborSnapshotMagic)]) == string(cborSnapshotMagic):
		if err := cbor.Unmarshal(data[len(cborSnapshotMagic):], &snapshot); err != nil {
			return Snapshot{}, fmt.Errorf("decode CBOR snapshot envelope: %w", err)
		}
		if snapshot.Codec != CodecCBOR {
			return Snapshot{}, errors.New("snapshot codec does not match its format header")
		}
	case string(data[:len(msgpackSnapshotMagic)]) == string(msgpackSnapshotMagic):
		if err := msgpack.Unmarshal(data[len(msgpackSnapshotMagic):], &snapshot); err != nil {
			return Snapshot{}, fmt.Errorf("decode MessagePack snapshot: %w", err)
		}
		if snapshot.Codec != CodecMsgpack {
			return Snapshot{}, errors.New("snapshot codec does not match its format header")
		}
	default:
		return Snapshot{}, errors.New("snapshot format header is invalid")
	}
	if err := decodeState(snapshot, destination); err != nil {
		return Snapshot{}, err
	}
	return snapshot, nil
}

func decodeState(snapshot Snapshot, destination interface{}) error {
	switch snapshot.Codec {
	case CodecCBOR:
		if err := cbor.Unmarshal(snapshot.State, destination); err != nil {
			return fmt.Errorf("decode CBOR snapshot state: %w", err)
		}
	case CodecMsgpack:
		if err := msgpack.Unmarshal(snapshot.State, destination); err != nil {
			return fmt.Errorf("decode MessagePack snapshot state: %w", err)
		}
	default:
		return fmt.Errorf("unsupported snapshot codec %q", snapshot.Codec)
	}
	return nil
}

type History struct {
	mu       sync.RWMutex
	capacity int
	entries  []Snapshot
}

func NewHistory(capacity int) (*History, error) {
	if capacity < 1 || capacity > 4096 {
		return nil, errors.New("snapshot history capacity must be between 1 and 4096")
	}
	return &History{capacity: capacity}, nil
}

func (history *History) Add(snapshot Snapshot) error {
	if history == nil {
		return errors.New("snapshot history is nil")
	}
	if snapshot.Codec != CodecCBOR && snapshot.Codec != CodecMsgpack {
		return fmt.Errorf("unsupported snapshot codec %q", snapshot.Codec)
	}
	if len(snapshot.State) == 0 || len(snapshot.State) > MaxSnapshotBytes {
		return errors.New("snapshot state size is invalid")
	}
	history.mu.Lock()
	defer history.mu.Unlock()
	for _, current := range history.entries {
		if current.Sequence == snapshot.Sequence {
			return fmt.Errorf("snapshot sequence %d already exists", snapshot.Sequence)
		}
	}
	snapshot.State = append([]byte(nil), snapshot.State...)
	history.entries = append(history.entries, snapshot)
	if len(history.entries) > history.capacity {
		history.entries = append([]Snapshot(nil), history.entries[len(history.entries)-history.capacity:]...)
	}
	return nil
}

func (history *History) Get(sequence uint64) (Snapshot, bool) {
	if history == nil {
		return Snapshot{}, false
	}
	history.mu.RLock()
	defer history.mu.RUnlock()
	for index := len(history.entries) - 1; index >= 0; index-- {
		if history.entries[index].Sequence == sequence {
			snapshot := history.entries[index]
			snapshot.State = append([]byte(nil), snapshot.State...)
			return snapshot, true
		}
	}
	return Snapshot{}, false
}

func (history *History) Restore(sequence uint64, destination interface{}) (Snapshot, error) {
	snapshot, found := history.Get(sequence)
	if !found {
		return Snapshot{}, fmt.Errorf("snapshot sequence %d is not in history", sequence)
	}
	if err := decodeState(snapshot, destination); err != nil {
		return Snapshot{}, err
	}
	return snapshot, nil
}
