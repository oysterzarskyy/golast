package assets

import (
	"bytes"
	"testing"
)

func TestContainerRoundTrip(t *testing.T) {
	want := []byte(`{"schemaVersion":1,"root":{"instances":[]}}`)
	packed, err := Pack(XMLModel, want)
	if err != nil {
		t.Fatal(err)
	}
	got, err := Unpack(packed)
	if err != nil {
		t.Fatal(err)
	}
	if got.Kind != XMLModel || !bytes.Equal(got.Payload, want) {
		t.Fatalf("unexpected container round trip: kind=%d payload=%s", got.Kind, got.Payload)
	}
}

func TestContainerRejectsTamperingAndUnsupportedInput(t *testing.T) {
	packed, err := Pack(Model, []byte("model"))
	if err != nil {
		t.Fatal(err)
	}
	packed[len(packed)-1] ^= 0xff
	if _, err := Unpack(packed); err == nil {
		t.Fatal("expected checksum or decompression error for modified container")
	}
	if _, err := Pack(0, nil); err == nil {
		t.Fatal("expected unsupported container kind to fail")
	}
}
