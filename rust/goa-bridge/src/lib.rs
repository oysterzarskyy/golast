use std::ffi::{c_char, CStr, CString};
use std::fmt;
use std::ptr::NonNull;

include!(concat!(env!("OUT_DIR"), "/goa_api_version.rs"));

#[repr(C)]
#[derive(Clone, Copy)]
pub enum Dialect {
    Lua55 = 1,
    Luau = 2,
}

#[repr(C)]
struct GoaVM {
    _private: [u8; 0],
}

extern "C" {
    fn goa_api_version() -> u32;
    fn goa_vm_create(dialect: Dialect) -> *mut GoaVM;
    fn goa_vm_destroy(vm: *mut GoaVM);
    fn goa_vm_run(
        vm: *mut GoaVM,
        source: *const c_char,
        source_length: usize,
        error_message: *mut c_char,
        error_capacity: usize,
    ) -> i32;
}

pub struct VM {
    handle: NonNull<GoaVM>,
}

#[derive(Debug)]
pub struct GoaError(String);

impl fmt::Display for GoaError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.0)
    }
}

impl std::error::Error for GoaError {}

impl VM {
    pub fn new(dialect: Dialect) -> Result<Self, GoaError> {
        if unsafe { goa_api_version() } != API_VERSION {
            return Err(GoaError(
                "Goa native API version does not match the shared dependency contract".into(),
            ));
        }
        let handle = NonNull::new(unsafe { goa_vm_create(dialect) })
            .ok_or_else(|| GoaError("could not create Goa VM".into()))?;
        Ok(Self { handle })
    }

    pub fn run(&mut self, source: &str) -> Result<(), GoaError> {
        let source = CString::new(source)
            .map_err(|_| GoaError("Goa source cannot contain NUL bytes".into()))?;
        let mut error_message = [0 as c_char; 512];
        let result = unsafe {
            goa_vm_run(
                self.handle.as_ptr(),
                source.as_ptr(),
                source.as_bytes().len(),
                error_message.as_mut_ptr(),
                error_message.len(),
            )
        };
        if result == 0 {
            let error = unsafe { CStr::from_ptr(error_message.as_ptr()) }
                .to_string_lossy()
                .into_owned();
            return Err(GoaError(error));
        }
        Ok(())
    }
}

impl Drop for VM {
    fn drop(&mut self) {
        unsafe { goa_vm_destroy(self.handle.as_ptr()) }
    }
}
