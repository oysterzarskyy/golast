package assets

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	rbxjson "github.com/robloxapi/rbxfile/json"
	"golast/deps/rbxadapter"
)

type document struct {
	SchemaVersion int             `json:"schemaVersion"`
	SourceFormat  string          `json:"sourceFormat"`
	Warnings      []string        `json:"warnings,omitempty"`
	Root          json.RawMessage `json:"root"`
}

func Convert(sourcePath, destinationPath string) error {
	sourceFile, err := os.Open(sourcePath)
	if err != nil {
		return fmt.Errorf("open Roblox source: %w", err)
	}
	defer sourceFile.Close()
	source, err := io.ReadAll(io.LimitReader(sourceFile, maxContainerSize+1))
	if err != nil {
		return fmt.Errorf("read Roblox source: %w", err)
	}
	if len(source) > maxContainerSize {
		return fmt.Errorf("source file exceeds the %d byte limit", maxContainerSize)
	}

	sourceFormat := strings.ToLower(filepath.Ext(sourcePath))
	kind, err := sourceKind(sourceFormat)
	if err != nil {
		return err
	}
	if err := validateContainerExtension(destinationPath, kind); err != nil {
		return err
	}
	root, warnings, err := rbxadapter.Decode(sourceFormat, bytes.NewReader(source))
	if err != nil {
		return err
	}
	rootJSON, err := rbxjson.Encode(root)
	if err != nil {
		return fmt.Errorf("encode Roblox instance tree: %w", err)
	}
	payload, err := json.Marshal(document{
		SchemaVersion: 1,
		SourceFormat:  sourceFormat,
		Warnings:      warnings,
		Root:          rootJSON,
	})
	if err != nil {
		return fmt.Errorf("serialize GLX document: %w", err)
	}
	packed, err := Pack(kind, payload)
	if err != nil {
		return err
	}
	if err := os.WriteFile(destinationPath, packed, 0o600); err != nil {
		return fmt.Errorf("write GLX file: %w", err)
	}
	return nil
}

func Export(sourcePath, destinationPath string) error {
	sourceFile, err := os.Open(sourcePath)
	if err != nil {
		return fmt.Errorf("open GLX source: %w", err)
	}
	defer sourceFile.Close()
	packed, err := io.ReadAll(io.LimitReader(sourceFile, maxContainerSize+headerSize+1))
	if err != nil {
		return fmt.Errorf("read GLX source: %w", err)
	}
	container, err := Unpack(packed)
	if err != nil {
		return err
	}
	var decoded document
	if err := json.Unmarshal(container.Payload, &decoded); err != nil {
		return fmt.Errorf("decode GLX document: %w", err)
	}
	if decoded.SchemaVersion != 1 {
		return fmt.Errorf("unsupported GLX document schema %d", decoded.SchemaVersion)
	}
	root, err := rbxjson.Decode(decoded.Root)
	if err != nil {
		return fmt.Errorf("decode Roblox instance tree: %w", err)
	}

	destinationFormat := strings.ToLower(filepath.Ext(destinationPath))
	switch destinationFormat {
	case ".rbxm", ".rbxmx":
		if container.Kind == Place {
			return errors.New("a place container cannot be exported as a model")
		}
	case ".rbxl", ".rbxlx":
		if container.Kind != Place {
			return errors.New("a model container cannot be exported as a place")
		}
	default:
		return fmt.Errorf("unsupported Roblox output extension %q", destinationFormat)
	}
	file, err := os.Create(destinationPath)
	if err != nil {
		return fmt.Errorf("create Roblox file: %w", err)
	}
	_, encodeErr := rbxadapter.Encode(destinationFormat, file, root)
	closeErr := file.Close()
	if encodeErr != nil {
		return encodeErr
	}
	if closeErr != nil {
		return fmt.Errorf("close Roblox file: %w", closeErr)
	}
	return nil
}

func sourceKind(ext string) (Kind, error) {
	switch ext {
	case ".rbxm":
		return Model, nil
	case ".rbxl":
		return Place, nil
	case ".rbxmx":
		return XMLModel, nil
	case ".rbxlx":
		return Place, nil
	default:
		return 0, fmt.Errorf("unsupported Roblox input extension %q", ext)
	}
}

func validateContainerExtension(path string, kind Kind) error {
	ext := strings.ToLower(filepath.Ext(path))
	expected := map[Kind]string{
		Model:    ".glxm",
		Place:    ".glxl",
		XMLModel: ".glxmx",
	}[kind]
	if ext != expected {
		return fmt.Errorf("source format requires output extension %q, got %q", expected, ext)
	}
	return nil
}

