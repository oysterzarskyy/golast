package contracts

import "testing"

func TestGLXContractConstants(t *testing.T) {
	if GLXVersion != 1 || GLXHeaderSize != 60 || MaxGLXPayloadSize != 256<<20 {
		t.Fatal("GLX v1 contract constants changed unexpectedly")
	}
	if got := GLXMagic(); got != [8]byte{'G', 'L', 'X', 'A', 'S', 'S', 'T', 0} {
		t.Fatalf("unexpected GLX magic: %v", got)
	}
	if !IsValidGLXKind(GLXKindXMLModel) || IsValidGLXKind(0) {
		t.Fatal("GLX kind validation is incorrect")
	}
}

func TestSnapshotMagic(t *testing.T) {
	if got := string(SnapshotMagic(SnapshotCodecCBOR)); got != "GLXS\x01C" {
		t.Fatalf("unexpected CBOR snapshot magic: %q", got)
	}
	if got := string(SnapshotMagic(SnapshotCodecMessagePack)); got != "GLXS\x01M" {
		t.Fatalf("unexpected MessagePack snapshot magic: %q", got)
	}
	if got := SnapshotMagic(0); got != nil {
		t.Fatalf("unsupported snapshot codec returned a header: %v", got)
	}
}
