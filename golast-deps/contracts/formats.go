package contracts

type GLXKind uint8

const (
	GLXKindModel GLXKind = iota + 1
	GLXKindPlace
	GLXKindXMLModel
)

const (
	GLXVersion       uint16 = 1
	GLXHeaderSize           = 60
	MaxGLXPayloadSize       = 256 << 20
	MaxSnapshotBytes        = 16 << 20
)

func GLXMagic() [8]byte {
	return [8]byte{'G', 'L', 'X', 'A', 'S', 'S', 'T', 0}
}

func IsValidGLXKind(kind GLXKind) bool {
	return kind == GLXKindModel || kind == GLXKindPlace || kind == GLXKindXMLModel
}

type SnapshotCodec uint8

const (
	SnapshotCodecCBOR SnapshotCodec = iota + 1
	SnapshotCodecMessagePack
)

func SnapshotMagic(codec SnapshotCodec) []byte {
	switch codec {
	case SnapshotCodecCBOR:
		return []byte{'G', 'L', 'X', 'S', 1, 'C'}
	case SnapshotCodecMessagePack:
		return []byte{'G', 'L', 'X', 'S', 1, 'M'}
	default:
		return nil
	}
}
