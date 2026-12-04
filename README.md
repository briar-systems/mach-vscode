# Mach VS Code Extension

Official editor support for the Mach programming language.

## About Mach

Mach is a statically typed, compiled systems language with explicit control over data layout and resource management. The language emphasizes:
- **Explicit control** - No implicit heap allocation, lifetime management, or type coercion
- **Predictable semantics** - Well-defined types and compile-time error checking
- **C interoperability** - Data layout and calling conventions align with the platform C ABI
- **Minimal core** - Small, orthogonal feature set that composes well

For the complete language specification, see the `doc/language/` directory in the [mach](https://github.com/briar-systems/mach) repository (`grammar.md` is the authoritative syntax reference).

## Features
- Syntax highlighting for Mach 7 (checked against 7.4), with standard TextMate scopes so the default light and dark themes color it:
  - Declarations `val`, `var`, `def`, `rec`, `uni`, `tag`, `fun`, `test`, `use` and `fwd`, with `pub` and `ext`
  - Control flow `if`/`or`, `for`, `brk`, `cnt`, `ret`, `fin`, and the `sel place.case` test
  - Every primitive type (`u1`, `u8` through `u512`, `i8` through `i512`, `f16`, `f32`, `f64`, `ptr`), vector types such as `f32x4` and `u8x16`, `*T`, `[N]T`, `[_]T`, `fun(...) T` and the secret marker `^T`
  - Generics `Pair[T]` and `f[T](x)`, record literals `Point{x: 1}` and tag literals `res[T, E].ok{v}`
  - Casts `::`, `:~` and `:>`, address-of `?` and dereference `@`, and the pack spread `...`
  - The comptime channel: `$if`/`$or`/`$each ... in`/`$error`, the intrinsics (`$size_of`, `$type_of`, `$fields`, `$cases`, `$zeroize`, ...) and `$mach`, `$project` and `$bin` reads
  - Decorators by their Mach 7 names, such as `#[inline("always")]`, `#[constant_time("hard")]`, `#[symbol("main")]` and `#[gpu.stage("compute")]`
  - Inline assembly `asm <selection> { ... }` with each instruction set's comments (`#` on x86 and RISC-V, `//` on aarch64, `;;` on WebAssembly) and `{name}` operands
  - Number literals with type suffixes, character and string escapes, and multi-line `\\` strings
  - `bool`, `usize`, `isize`, `char` and `str` are std names, not keywords: they are scoped as library types where a type is written, and `true` and `false` as constants
- Line comments with `#`, including toggle comment
- Bracket and quote auto-closing and surrounding pairs, and indentation after an open bracket

## Getting Started
1. Install the extension from the Marketplace or install a packaged `.vsix` in VS Code
2. Open a `.mach` source file - syntax highlighting and comment toggling work out-of-the-box
3. Pair with the `mach` compiler from the [mach](https://github.com/briar-systems/mach) repository

## Contributing
- Report syntax gaps or highlighting bugs in the [mach-vscode](https://github.com/briar-systems/mach-vscode) repository
- For language design issues, see the main [mach](https://github.com/briar-systems/mach) repository
- `npm test` runs the grammar tests in `test/grammar`. Each file there is a Mach source file of assertion comments that also passes `mach check test/grammar`
- Releases are published to the Marketplace by the `CD` workflow (`cd.yml`) when a GitHub release is published
