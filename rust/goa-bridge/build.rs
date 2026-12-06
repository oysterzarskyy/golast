use std::env;
use std::path::PathBuf;

fn main() {
    let manifest_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR").expect("Cargo manifest directory"));
    let source_dir = manifest_dir.join("../../src");
    let install_dir = cmake::Config::new(source_dir)
        .define("BUILD_TESTING", "OFF")
        .build();

    println!("cargo:rustc-link-search=native={}", install_dir.join("engine").display());
    println!("cargo:rustc-link-lib=static=goa");
    println!("cargo:rustc-link-lib=static=Luau.Compiler");
    println!("cargo:rustc-link-lib=static=Luau.VM");
    println!("cargo:rustc-link-lib=static=Luau.Ast");
    println!("cargo:rustc-link-lib=static=Luau.Bytecode");
    println!("cargo:rustc-link-lib=static=Luau.Common");

    match env::var("CARGO_CFG_TARGET_ENV").as_deref() {
        Ok("msvc") => {}
        Ok("gnu") if env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") => {
            println!("cargo:rustc-link-lib=dylib=stdc++");
        }
        _ => {
            if env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
                println!("cargo:rustc-link-lib=dylib=c++");
            } else {
                println!("cargo:rustc-link-lib=dylib=stdc++");
            }
            if env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("linux") {
                println!("cargo:rustc-link-lib=dylib=dl");
                println!("cargo:rustc-link-lib=dylib=pthread");
            }
            println!("cargo:rustc-link-lib=dylib=m");
        }
    }

    println!("cargo:rerun-if-changed={}", source_dir.display());
    println!("cargo:rerun-if-changed={}", manifest_dir.join("../../vendors/lua_5.5.1/src").display());
}
