# Changelog

All notable changes to this extension are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [5.5.0] - 2026-12-10

Syntax highlighting for mach's intermediate and assembly listings: mirl (`.mirl`) and masc (`.masc`) files (#45, #47).

### Added

- A `mirl` language for `.mirl` files, with a TextMate grammar and a language configuration for `#` comments, brackets and indentation (#45). Keywords, types, opcodes, callees, labels and branch targets, values and parameters, attributes, literals and comments are colored. Opcodes are scoped by where they stand, at the head of an operation, and attributes read the same inline or on lines of their own, as mirl 0.15 writes them.
- A `masc` language for `.masc` files, the assembly listings mach's `--emit asm` writes, with a TextMate grammar and a language configuration for `#` line comments, `/* */` block comments, brackets and indentation (#47). Mnemonics, x86 prefixes, directives, labels and numbered label references, encoding forms such as `{vex3}`, registers and operand words such as `qword ptr` and `lsl`, specifiers such as `@PLT`, `:lo12:` and `%hi(...)`, AArch64's `#` immediates, literals and comments are colored, along with SPIR-V ids and the WebAssembly text's list heads, instructions, value types and `$` names. Toggle comment writes `#`, which is the comment of x86 and RISC-V but not of AArch64.
- Opening a `.mirl` or `.masc` file activates the extension and starts `mach lsp`, as opening a `.mach` file does. The server is only ever sent `.mach` documents.

## [5.4.0] - 2026-12-04

The extension starts the compiler's own language server, `mach lsp` (#41).

### Added

- A language client for `mach lsp`, the language server in the Mach compiler since 7.10: diagnostics, hover, go to definition and type definition, references, rename, document highlight, document and workspace symbols, folding and selection ranges, call hierarchy, semantic highlighting, inlay hints, signature help, quick fixes, formatting and completion. The server is the `mach` on `PATH`, or the one `mach.server.path` names, so it is the compiler you build with. Problems with the project itself are reported on its `mach.toml`.
- Before it starts the server the extension runs `mach --version` once. With no compiler found, or one older than 7.10, it says so in one message and starts nothing. Syntax highlighting needs no compiler.
- The language status item shows which compiler is serving, such as `mach 7.10.0`, with a Restart action, and the command `Mach: Restart Language Server` restarts it by hand.
- The settings `mach.server.enabled`, `mach.server.path`, `mach.server.traceFile`, `mach.server.requestDeadlineMs` and `mach.trace.server`. A change to a `mach.server.*` setting restarts the server.
- In a workspace that is not trusted the server still runs, and `mach.server.path` and `mach.server.traceFile` are read from user settings only.

## [5.3.0] - 2026-11-29

Syntax highlighting now follows Mach 7, checked against mach 7.4.0 (#36).

### Added

- Inline assembly blocks with Mach 7 heads such as `asm x86-64 {`, `asm armv8-a {`, `asm rv64i {` and `asm wasm1,simd128 {`. Each body uses its own instruction set's comments: `#` on x86 and RISC-V, `//` on aarch64 (where `#1` is an immediate, not a comment), and `;;` and `(; ... ;)` on WebAssembly. `{name}` operands, instructions and numeric labels are colored, and braces inside a body no longer end the block early. Before this release a Mach 7 head did not match, so the whole block was colored as Mach code.
- The primitive types `u1`, `u128`, `u256`, `u512`, `i128`, `i256`, `i512` and `f16`, and vector types such as `f32x4`, `i32x8` and `u8x16`.
- The secret marker `^T` in any type, and casts to any type, as in `x::^u8`, `x::[4]u8`, `x::Box[T]` and `x:>u64`.
- Decorators by their Mach 7 names, including `export`, `weak`, `noreturn`, `constant_time`, `vectorize`, `extension`, `volatile`, `at`, `thread`, `testing`, `expect`, `intrinsic`, `handle`, `abi_type` and the `gpu.` family. Their arguments are colored as expressions, as in `#[align($align_of(T))]`.
- The comptime intrinsics (`$size_of`, `$align_of`, `$length_of`, `$offset_of`, `$type_of`, `$type_name`, `$type_id`, `$pointee_of`, `$discriminant_of`, the `$is_` predicates, `$holds_secret`, `$fields`, `$cases`, `$zeroize`), with a type argument colored as a type. `$mach`, `$project` and `$bin` are colored as language variables, and `$each x in` colors its loop variable and `in`.
- Multi-line strings, where each line starts with `\\`.
- Number suffixes are colored apart from the digits (`255u8`, `1.5f16`). Only the suffixes Mach accepts are recognised, and a malformed number such as `7u7` is marked invalid.
- The case in `sel place.case`, and in tag literals such as `res[T, E].ok{v}`, is colored as a tag case.
- Grammar tests over a small Mach project that passes `mach check`, run by `npm test` and CI.

### Changed

- Types are colored only where a type is written: bindings, parameters, return types, fields, tag payloads, `def`, casts and generic arguments. Values in a record literal such as `Point{x: a + b}` are no longer colored as types.
- Scopes follow the common TextMate names, so the default light and dark themes color Mach without a custom theme. Declaration keywords are `storage.type` (they were `keyword.declaration`), `use` and `fwd` are `keyword.control.import`, decorators are `meta.attribute` with the name as `entity.name.function.decorator`, user types are `entity.name.type` and tag cases are `variable.other.enummember`.
- `bool`, `usize`, `isize`, `char` and `str` are std names, not keywords. They are colored as library types where a type is written, and `true` and `false` as constants.
- The language configuration no longer auto-closes the backtick, which is not a Mach token. Quotes no longer auto-close inside strings and comments, `$size_of` and other `$` names select as one word, and the editor indents after an open bracket.
- The README describes Mach 7 syntax and says how releases are published.

### Removed

- The `fun (self: T) name(...)` method form, which Mach does not have.
- The Mach 6 decorator names `#[noinline]` and `#[oblivious]`, and a bare `#[inline]`. A decorator that takes arguments is colored only when it has them.
- Keyword coloring of `in`, `asm`, `brk` and `cnt` where they are ordinary names. `in` is a keyword only in `$each x in`, `asm` only where it opens a block, and `brk` and `cnt` only as `brk;` and `cnt;`.
- The `$NAME` compile-time constant form, which Mach does not have.

## [5.2.0] - 2026-09-26

### Added

- mach 6 test declarations: in `test <identifier> { ... }` the keyword scopes as `keyword.declaration.mach` and the identifier as `entity.name.function.test.mach`, with or without a leading `pub` or `ext`. A string after `test` reads as a plain string (#31).

## [5.1.2] - 2026-09-19

### Changed

- Copyright and `author` now name Briar Systems LLC. `package.json` adds `bugs` and `homepage` links to the briar-systems repository.

## [5.1.1] - 2026-09-16

### Fixed

- The packaged license text is corrected to MIT. 5.1.0 shipped the Unlicense text from the original scaffold.
- `package.json` declares `"license": "MIT"`.

[Unreleased]: https://github.com/briar-systems/mach-vscode/compare/v5.4.0...HEAD
[5.4.0]: https://github.com/briar-systems/mach-vscode/compare/v5.3.0...v5.4.0
[5.3.0]: https://github.com/briar-systems/mach-vscode/compare/v5.2.0...v5.3.0
[5.2.0]: https://github.com/briar-systems/mach-vscode/compare/v5.1.2...v5.2.0
[5.1.2]: https://github.com/briar-systems/mach-vscode/compare/v5.1.1...v5.1.2
[5.1.1]: https://github.com/briar-systems/mach-vscode/compare/v5.1.0...v5.1.1
