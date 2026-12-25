use glyph_core::ast::ThemeId;
use glyph_core::{CompileOptions, compile, compile_with_options};
use std::env;
use std::fs;
use std::path::PathBuf;
use std::process::ExitCode;

const VERSION: &str = "0.1.0";

fn print_help() {
    println!(
        "glyph v{VERSION} (GlyphUML Compiler)

Usage:
  glyph build <input.glyph> [-o output.svg] [--theme ink|drafting|cobalt|parchment] [--transparent]
  glyph check <input.glyph>
  glyph bench [--nodes 100] [--runs 50]
  glyph --version
  glyph --help"
    );
}

fn parse_theme(s: &str) -> Result<ThemeId, String> {
    match s.to_ascii_lowercase().as_str() {
        "ink" | "light" | "vellum" => Ok(ThemeId::Ink),
        "drafting" | "dark" | "obsidian" => Ok(ThemeId::Drafting),
        "cobalt" | "blueprint" => Ok(ThemeId::Cobalt),
        "parchment" | "archival" => Ok(ThemeId::Parchment),
        other => Err(format!(
            "Unknown theme '{other}'. Expected ink, drafting, cobalt, or parchment."
        )),
    }
}

fn run_bench(nodes: usize, runs: usize) -> ExitCode {
    let mut src = String::from("theme obsidian\ndirection right\n");
    for i in 0..nodes {
        src.push_str(&format!("n{i}: \"Service {i}\"\n"));
        if i > 0 {
            src.push_str(&format!("n{} -> n{i} : \"rpc\"\n", i - 1));
        }
    }

    let mut total_us: u128 = 0;
    let mut svg_bytes = 0usize;
    for _ in 0..runs {
        match compile(&src) {
            Ok(out) => {
                total_us += out.elapsed_us;
                svg_bytes = out.svg.len();
            }
            Err(e) => {
                eprintln!("{e}");
                return ExitCode::FAILURE;
            }
        }
    }

    let avg_us = total_us as f64 / runs.max(1) as f64;
    println!(
        "GlyphUML bench: {nodes} nodes, {runs} runs | avg {avg_us:.1} us ({:.3} ms) | SVG {svg_bytes} bytes",
        avg_us / 1000.0
    );
    ExitCode::SUCCESS
}

fn main() -> ExitCode {
    let args: Vec<String> = env::args().skip(1).collect();
    if args.is_empty() || matches!(args[0].as_str(), "--help" | "-h" | "help") {
        print_help();
        return ExitCode::SUCCESS;
    }
    if matches!(args[0].as_str(), "--version" | "-v") {
        println!("{VERSION}");
        return ExitCode::SUCCESS;
    }

    match args[0].as_str() {
        "check" => {
            let Some(input) = args.get(1) else {
                eprintln!("Usage: glyph check <input.glyph>");
                return ExitCode::FAILURE;
            };
            let source = match fs::read_to_string(input) {
                Ok(s) => s,
                Err(e) => {
                    eprintln!("error: cannot read '{input}': {e}");
                    return ExitCode::FAILURE;
                }
            };
            match compile(&source) {
                Ok(out) => {
                    println!(
                        "OK: {} ({} nodes, {} edges, {} us)",
                        input, out.node_count, out.edge_count, out.elapsed_us
                    );
                    ExitCode::SUCCESS
                }
                Err(diag) => {
                    eprint!("{diag}");
                    ExitCode::FAILURE
                }
            }
        }
        "build" => {
            let Some(input) = args.get(1) else {
                eprintln!("Usage: glyph build <input.glyph> [-o output.svg]");
                return ExitCode::FAILURE;
            };
            let mut output_path: Option<PathBuf> = None;
            let mut opts = CompileOptions::default();
            let mut i = 2;
            while i < args.len() {
                match args[i].as_str() {
                    "-o" | "--output" => {
                        if let Some(p) = args.get(i + 1) {
                            output_path = Some(PathBuf::from(p));
                            i += 2;
                        } else {
                            eprintln!("error: missing path after -o");
                            return ExitCode::FAILURE;
                        }
                    }
                    "--theme" => {
                        if let Some(t) = args.get(i + 1) {
                            match parse_theme(t) {
                                Ok(theme) => opts.theme_override = Some(theme),
                                Err(e) => {
                                    eprintln!("error: {e}");
                                    return ExitCode::FAILURE;
                                }
                            }
                            i += 2;
                        } else {
                            eprintln!("error: missing theme after --theme");
                            return ExitCode::FAILURE;
                        }
                    }
                    "--transparent" => {
                        opts.transparent = true;
                        i += 1;
                    }
                    other => {
                        eprintln!("error: unknown option '{other}'");
                        return ExitCode::FAILURE;
                    }
                }
            }

            let source = match fs::read_to_string(input) {
                Ok(s) => s,
                Err(e) => {
                    eprintln!("error: cannot read '{input}': {e}");
                    return ExitCode::FAILURE;
                }
            };

            let out = match compile_with_options(&source, &opts) {
                Ok(o) => o,
                Err(diag) => {
                    eprint!("{diag}");
                    return ExitCode::FAILURE;
                }
            };

            let target = output_path.unwrap_or_else(|| PathBuf::from(input).with_extension("svg"));
            if let Err(e) = fs::write(&target, &out.svg) {
                eprintln!("error: cannot write '{}': {e}", target.display());
                return ExitCode::FAILURE;
            }
            println!(
                "Built {} ({}x{}, {} us)",
                target.display(),
                out.width as usize,
                out.height as usize,
                out.elapsed_us
            );
            ExitCode::SUCCESS
        }
        "bench" => {
            let mut nodes = 100usize;
            let mut runs = 50usize;
            let mut i = 1;
            while i < args.len() {
                match args[i].as_str() {
                    "--nodes" => {
                        if let Some(v) = args.get(i + 1).and_then(|s| s.parse().ok()) {
                            nodes = v;
                            i += 2;
                        } else {
                            i += 1;
                        }
                    }
                    "--runs" => {
                        if let Some(v) = args.get(i + 1).and_then(|s| s.parse().ok()) {
                            runs = v;
                            i += 2;
                        } else {
                            i += 1;
                        }
                    }
                    _ => i += 1,
                }
            }
            run_bench(nodes, runs)
        }
        other => {
            eprintln!("error: unknown command '{other}'. Run 'glyph --help'.");
            ExitCode::FAILURE
        }
    }
}
