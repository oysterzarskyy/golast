package network

import (
	"net"
	"testing"
)

func TestSnapshotRoundTripAndHistory(t *testing.T) {
	state := map[string][]int{"position": []int{1, 2, 3}}
	encoded, err := EncodeSnapshot(7, state, CodecCBOR)
	if err != nil {
		t.Fatal(err)
	}
	state["position"][0] = 100

	var restored map[string][]int
	snapshot, err := DecodeSnapshot(encoded, &restored)
	if err != nil {
		t.Fatal(err)
	}
	if snapshot.Sequence != 7 || restored["position"][0] != 1 {
		t.Fatalf("snapshot did not preserve the original state: %#v", restored)
	}

	history, err := NewHistory(2)
	if err != nil {
		t.Fatal(err)
	}
	if err := history.Add(snapshot); err != nil {
		t.Fatal(err)
	}
	if _, found := history.Get(7); !found {
		t.Fatal("snapshot history did not retain the recorded sequence")
	}
	var rolledBack map[string][]int
	restoredSnapshot, err := history.Restore(7, &rolledBack)
	if err != nil {
		t.Fatal(err)
	}
	if restoredSnapshot.Sequence != 7 || rolledBack["position"][0] != 1 {
		t.Fatalf("snapshot rollback restored unexpected state: %#v", rolledBack)
	}
	if _, err := history.Restore(99, &rolledBack); err == nil {
		t.Fatal("missing snapshot rollback should fail")
	}
	if _, err := NewHistory(0); err == nil {
		t.Fatal("invalid history capacity should fail")
	}
}

func TestSnapshotRejectsUnknownCodec(t *testing.T) {
	if _, err := EncodeSnapshot(1, map[string]int{"x": 1}, Codec("unknown")); err == nil {
		t.Fatal("unknown snapshot codec should fail")
	}
}

func TestMessagePackSnapshotAndKCPFrameRoundTrip(t *testing.T) {
	encoded, err := EncodeSnapshot(9, map[string]string{"state": "ready"}, CodecMsgpack)
	if err != nil {
		t.Fatal(err)
	}
	var restored map[string]string
	snapshot, err := DecodeSnapshot(encoded, &restored)
	if err != nil {
		t.Fatal(err)
	}
	if snapshot.Sequence != 9 || restored["state"] != "ready" {
		t.Fatalf("unexpected restored snapshot: %#v %#v", snapshot, restored)
	}

	reader, writer := net.Pipe()
	defer reader.Close()
	defer writer.Close()
	done := make(chan error, 1)
	go func() {
		done <- WriteKCPFrame(writer, encoded)
	}()
	frame, err := ReadKCPFrame(reader)
	if err != nil {
		t.Fatal(err)
	}
	if err := <-done; err != nil {
		t.Fatal(err)
	}
	if string(frame) != string(encoded) {
		t.Fatal("KCP framing changed the snapshot bytes")
	}
}
