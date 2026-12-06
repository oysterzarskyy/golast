package assets

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"

	"github.com/robloxapi/rbxfile"
	"github.com/robloxapi/rbxfile/rbxlx"
)

func TestConvertXMLModelAndPlace(t *testing.T) {
	var source bytes.Buffer
	if _, err := (rbxlx.Encoder{}).Encode(&source, &rbxfile.Root{}); err != nil {
		t.Fatalf("encode XML fixture: %v", err)
	}

	for _, test := range []struct {
		sourceExtension string
		outputExtension string
	}{
		{sourceExtension: ".rbxmx", outputExtension: ".glxmx"},
		{sourceExtension: ".rbxlx", outputExtension: ".glxl"},
	} {
		t.Run(test.sourceExtension, func(t *testing.T) {
			directory := t.TempDir()
			sourcePath := filepath.Join(directory, "source"+test.sourceExtension)
			outputPath := filepath.Join(directory, "output"+test.outputExtension)
			if err := os.WriteFile(sourcePath, source.Bytes(), 0o600); err != nil {
				t.Fatalf("write XML fixture: %v", err)
			}
			if err := Convert(sourcePath, outputPath); err != nil {
				t.Fatalf("convert XML source: %v", err)
			}
			if _, err := os.Stat(outputPath); err != nil {
				t.Fatalf("converted container was not written: %v", err)
			}
		})
	}
}
