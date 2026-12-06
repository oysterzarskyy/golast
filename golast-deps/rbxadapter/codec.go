package rbxadapter

import (
	"fmt"
	"io"
	"strings"

	"github.com/robloxapi/rbxfile"
	"github.com/robloxapi/rbxfile/rbxl"
	"github.com/robloxapi/rbxfile/rbxlx"
)

func Decode(format string, source io.Reader) (*rbxfile.Root, []string, error) {
	format = strings.ToLower(format)
	var root *rbxfile.Root
	var warning error
	var err error

	switch format {
	case ".rbxm":
		root, warning, err = (rbxl.Decoder{Mode: rbxl.Model}).Decode(source)
	case ".rbxl":
		root, warning, err = (rbxl.Decoder{Mode: rbxl.Place}).Decode(source)
	case ".rbxmx", ".rbxlx":
		root, warning, err = (rbxlx.Decoder{}).Decode(source)
	default:
		return nil, nil, fmt.Errorf("unsupported Roblox input extension %q", format)
	}
	if err != nil {
		return nil, nil, fmt.Errorf("decode %s: %w", format, err)
	}
	if warning == nil {
		return root, nil, nil
	}
	return root, []string{warning.Error()}, nil
}

func Encode(format string, destination io.Writer, root *rbxfile.Root) ([]string, error) {
	format = strings.ToLower(format)
	var warning error
	var err error

	switch format {
	case ".rbxm":
		_, err = (rbxl.Encoder{Mode: rbxl.Model}).Encode(destination, root)
	case ".rbxl":
		_, err = (rbxl.Encoder{Mode: rbxl.Place}).Encode(destination, root)
	case ".rbxmx", ".rbxlx":
		warning, err = (rbxlx.Encoder{}).Encode(destination, root)
	default:
		return nil, fmt.Errorf("unsupported Roblox output extension %q", format)
	}
	if err != nil {
		return nil, fmt.Errorf("encode %s: %w", format, err)
	}
	if warning == nil {
		return nil, nil
	}
	return []string{warning.Error()}, nil
}
