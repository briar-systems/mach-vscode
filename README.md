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
- The compiler's own language server, `mach lsp`: diagnostics, hover, go to definition, formatting and more, described under [Language Server](#language-server)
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
- Syntax highlighting for mirl (`.mirl`), the text form of [mirl](https://github.com/briar-systems/mirl)'s IR that mach's `--emit ir` writes: its keywords, types, opcodes (told apart by where they stand), callees, block labels and branch targets, values, attributes on the line of what they mark or on lines of their own, literals, comments, inline assembly and the debug table
- Syntax highlighting for masc (`.masc`), [masc](https://github.com/briar-systems/masc)'s assembly source that mach's `--emit asm` writes, for x86, AArch64, RISC-V, SPIR-V and WebAssembly: mnemonics and directives (told apart by where they stand), labels and numbered label references, registers and operand words such as `qword ptr` and `lsl` (told apart by their spelling), encoding forms such as `{vex3}`, relocation specifiers (`@PLT`, `:lo12:`, `%hi(...)`), literals and each set's comments (`#` on x86 and RISC-V, where a `#` right before a value is AArch64's immediate, `//` on AArch64, `;` on SPIR-V, `;;` and `(; ;)` on WebAssembly, and `/* */`). Toggle comment writes `#`
- Line comments with `#`, including toggle comment
- Bracket and quote auto-closing and surrounding pairs, and indentation after an open bracket

## Language Server
The extension starts `mach lsp`, the language server that is part of the Mach compiler, and connects VS Code to it. There is no second program to install or keep in step: the server is the compiler you installed, so it reads your source and `mach.toml` exactly as `mach build` does.

- It needs mach 7.10 or later, as `mach` on `PATH` or at the path in `mach.server.path`. Releases are on the [mach releases page](https://github.com/briar-systems/mach/releases)
- It answers diagnostics, hover, go to definition and type definition, references, rename, document highlight, document and workspace symbols, folding and selection ranges, call hierarchy, semantic highlighting, inlay hints, signature help, quick fixes, formatting and completion
- It serves `.mach` files, and starts when a Mach file is opened or the workspace root holds a `mach.toml`
- Problems with the project itself are reported on its `mach.toml`, when the project is loaded and when the file is saved. The server reads the manifest from disk, so an unsaved edit to it is not checked
- The language status item (the `{}` in the status bar while a Mach file is open) shows which compiler is serving, such as `mach 7.10.0`, with the command it was started as and a Restart action
- Before it starts the server the extension runs `mach --version` once. When no compiler is found, or the one found is older than 7.10, it says so in one message and starts nothing. A change to `mach.server.path` starts the server by itself, and after installing a compiler `Mach: Restart Language Server` does, with no window reload

### Settings

| Setting | Default | Meaning |
|---|---|---|
| `mach.server.enabled` | `true` | Start the language server |
| `mach.server.path` | empty | The compiler to run: an absolute path, or a name found on `PATH`. Empty means `mach` from `PATH` |
| `mach.server.traceFile` | empty | The file the server appends its trace to. A relative path is under the workspace root. Empty means the trace goes to the output channel |
| `mach.server.requestDeadlineMs` | unset | How long the server may spend on one message while a request waits, in milliseconds, at least `1000`. Unset means the server default |
| `mach.trace.server` | `messages` | How much the trace records: `messages` or `verbose` |

The server reads its configuration once, when it starts, so a change to any `mach.server.*` setting restarts it. `Mach: Restart Language Server` in the Command Palette restarts it by hand.

### Tracing
The trace is on while the log level of the `Mach Language Server` output channel is Trace. Set it from the gear in the Output panel, or with `Developer: Set Log Level...`. `mach.trace.server` then picks how much is recorded: `messages` is one line per message, and `verbose` adds the message bodies, which hold your source. The server writes its side of the trace to `mach.server.traceFile` when one is set, and to the output channel otherwise.

`MACH_LSP_TRACE` in the environment does not survive in VS Code, because the client tells the server its own trace level, which is off unless the log level is Trace, each time any setting changes, and the server follows the last level it was told.

### Workspace Trust
In a workspace you have not trusted the server still runs, and the workspace cannot name the program or the trace file: `mach.server.path` and `mach.server.traceFile` are read from your user settings only. In a trusted workspace they can be set per workspace.

## Getting Started
1. Install the extension from the Marketplace or install a packaged `.vsix` in VS Code
2. Install the `mach` compiler, 7.10 or later, from the [mach](https://github.com/briar-systems/mach) repository and put it on `PATH`
3. Open a Mach project. Syntax highlighting and comment toggling work with no compiler at all, and the language server starts when one is found

## Contributing
- Report syntax gaps or highlighting bugs in the [mach-vscode](https://github.com/briar-systems/mach-vscode) repository
- For language design issues, see the main [mach](https://github.com/briar-systems/mach) repository
- `npm test` runs the grammar tests in `test/grammar` and the unit tests in `test/unit`. Each grammar file is a Mach source file of assertion comments that also passes `mach check test/grammar`. The mirl and masc grammars' files are in `test/grammar/mirl` and `test/grammar/masc`, outside the Mach project. The unit tests cover `lib/server.js`, which holds everything about the language server that does not need VS Code: the command, the version check and the options sent to the server
- `npm run test:integration` drives the extension in a real VS Code against a real `mach lsp`, over the small project in `test/integration/fixture`. It runs locally and is not a CI job. `MACH` names the compiler to test against, 7.10 or later. `MACH_OLD` names a compiler older than 7.10 for the case that refuses one, which is skipped without it. `VSCODE` names the editor's own executable, such as `/usr/share/code/code` and not the `code` launcher script. Without it a copy of VS Code is downloaded into `.vscode-test`, where everything else the suite writes also goes. On Linux the editor runs headless and opens no window

  ```sh
  MACH=/path/to/mach MACH_OLD=/path/to/older/mach VSCODE=/usr/share/code/code npm run test:integration
  ```
- Releases are published to the Marketplace by the `CD` workflow (`cd.yml`) when a GitHub release is published
