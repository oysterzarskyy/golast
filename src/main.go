
/*

LICENSED WITH GNU GPLV3

Credits to https://github.com/oysterzarskyy:

Golast, LLC., hereby disclaims all copyright interest in the program “Golast” (which is a inspiration of Roblox, inc. made by David Baszucki) written by oysterzarskyy/T. Cawley.

signature of T. Cawley 5th December 2026, first day of building was 4th of December.
T. Cawley, Founder of Golast, LLC. and its Programs, goplauncher, and Golast itself.

*/

package main

/*
#cgo CXXFLAGS: -std=c++17 -DGOLAST_ENGINE_BUILD
#cgo !darwin LDFLAGS: -lstdc++
#cgo darwin LDFLAGS: -lc++
#include <stdlib.h>
#include "engine_api.h"
*/
import "C"

import (
	"bytes"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"unsafe"

	"golast/engine/pkg/assets"
	"golast/engine/pkg/goa"
)

type scenePart struct {
	ID     string  `json:"id"`
	Name   string  `json:"name"`
	Shape  string  `json:"shape"`
	X      float64 `json:"x"`
	Y      float64 `json:"y"`
	Z      float64 `json:"z"`
	ScaleX float64 `json:"scaleX"`
	ScaleY float64 `json:"scaleY"`
	ScaleZ float64 `json:"scaleZ"`
	Color  string  `json:"color"`
	Roughness *float64 `json:"roughness"`
	Metalness *float64 `json:"metalness"`
	Clearcoat *float64 `json:"clearcoat"`
}

type worldBounds struct {
	Min [3]float32 `json:"min"`
	Max [3]float32 `json:"max"`
}

type sceneSummary struct {
	EngineVersion string       `json:"engineVersion"`
	PartCount     int          `json:"partCount"`
	WorldBounds   *worldBounds `json:"worldBounds"`
}

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "golast-engine:", err)
		os.Exit(1)
	}
}

func run() error {
	scenePath := flag.String("scene", "-", "path to a JSON scene array, or - to read stdin")
	scriptPath := flag.String("script", "", "path to a Goa script to execute")
	dialectName := flag.String("dialect", "luau", "script dialect: lua55 or luau")
	convertInput := flag.String("convert", "", "convert an .rbxm/.rbxl/.rbxmx/.rbxlx file to a GLX container")
	exportInput := flag.String("export", "", "export a .glxm/.glxl/.glxmx container to Roblox format")
	outputPath := flag.String("output", "", "destination path used with --convert or --export")
	flag.Parse()
	if flag.NArg() != 0 {
		return errors.New("unexpected positional arguments; use --scene or --script")
	}

	if *convertInput != "" || *exportInput != "" {
		if *convertInput != "" && *exportInput != "" {
			return errors.New("--convert and --export cannot be used together")
		}
		if *outputPath == "" {
			return errors.New("--output is required with --convert or --export")
		}
		if *scenePath != "-" || *scriptPath != "" {
			return errors.New("asset conversion cannot be combined with --scene or --script")
		}
		if *convertInput != "" {
			return assets.Convert(*convertInput, *outputPath)
		}
		return assets.Export(*exportInput, *outputPath)
	}
	if *outputPath != "" {
		return errors.New("--output requires --convert or --export")
	}

	if *scriptPath != "" {
		if *scenePath != "-" {
			return errors.New("--scene and --script cannot be used together")
		}
		source, err := os.ReadFile(*scriptPath)
		if err != nil {
			return fmt.Errorf("read Goa script %q: %w", *scriptPath, err)
		}

		var dialect goa.Dialect
		switch *dialectName {
		case "lua55":
			dialect = goa.Lua55
		case "luau":
			dialect = goa.Luau
		default:
			return errors.New("--dialect must be lua55 or luau")
		}
		vm, err := goa.New(dialect)
		if err != nil {
			return err
		}
		defer vm.Close()
		return vm.Execute(string(source))
	}

	sceneData, err := readScene(*scenePath)
	if err != nil {
		return err
	}

	var parts []scenePart
	decoder := json.NewDecoder(bytes.NewReader(sceneData))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&parts); err != nil {
		return fmt.Errorf("decode scene JSON: %w", err)
	}
	if err := decoder.Decode(&struct{}{}); err != io.EOF {
		if err == nil {
			return errors.New("scene must contain exactly one JSON value")
		}
		return fmt.Errorf("decode scene JSON: %w", err)
	}
	if parts == nil {
		return errors.New("scene must be a JSON array")
	}

	engine := C.golast_engine_create()
	if engine == nil {
		return errors.New("could not create the native C++ engine")
	}
	defer C.golast_engine_destroy(engine)

	for index, part := range parts {
		if err := addPart(engine, part); err != nil {
			return fmt.Errorf("scene part %d: %w", index, err)
		}
	}

	summary := sceneSummary{
		EngineVersion: "1.0.0",
		PartCount:     int(C.golast_engine_part_count(engine)),
	}
	var bounds C.GolastBounds
	if C.golast_engine_get_bounds(engine, &bounds) != 0 {
		summary.WorldBounds = &worldBounds{
			Min: [3]float32{float32(bounds.min_x), float32(bounds.min_y), float32(bounds.min_z)},
			Max: [3]float32{float32(bounds.max_x), float32(bounds.max_y), float32(bounds.max_z)},
		}
	}

	encoder := json.NewEncoder(os.Stdout)
	encoder.SetIndent("", "  ")
	if err := encoder.Encode(summary); err != nil {
		return fmt.Errorf("write scene summary: %w", err)
	}
	return nil
}

func readScene(path string) ([]byte, error) {
	if path == "-" {
		data, err := io.ReadAll(os.Stdin)
		if err != nil {
			return nil, fmt.Errorf("read scene from stdin: %w", err)
		}
		return data, nil
	}

	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read scene file %q: %w", path, err)
	}
	return data, nil
}

func addPart(engine *C.GolastEngine, part scenePart) error {
	id := C.CString(part.ID)
	name := C.CString(part.Name)
	shape := C.CString(part.Shape)
	color := C.CString(part.Color)
	defer C.free(unsafe.Pointer(id))
	defer C.free(unsafe.Pointer(name))
	defer C.free(unsafe.Pointer(shape))
	defer C.free(unsafe.Pointer(color))

	input := C.GolastPartInput{
		id:      id,
		name:    name,
		shape:   shape,
		x:       C.float(part.X),
		y:       C.float(part.Y),
		z:       C.float(part.Z),
		scale_x: C.float(part.ScaleX),
		scale_y: C.float(part.ScaleY),
		scale_z: C.float(part.ScaleZ),
		color:   color,
	}
	roughness, metalness, clearcoat := 0.72, 0.0, 0.0
	if part.Shape == "sphere" {
		roughness, metalness, clearcoat = 0.48, 0.08, 0.08
	}
	if part.Roughness != nil {
		roughness = *part.Roughness
	}
	if part.Metalness != nil {
		metalness = *part.Metalness
	}
	if part.Clearcoat != nil {
		clearcoat = *part.Clearcoat
	}
	var errorMessage [256]C.char
	if C.golast_engine_add_part_material(
		engine,
		&input,
		C.float(roughness),
		C.float(metalness),
		C.float(clearcoat),
		&errorMessage[0],
		C.size_t(len(errorMessage)),
	) == 0 {
		return errors.New(C.GoString(&errorMessage[0]))
	}
	return nil
}