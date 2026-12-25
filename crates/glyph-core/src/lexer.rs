use crate::ast::{Diagnostic, Span};

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TokenKind {
    Ident(String),
    Str(String),
    Colon,
    Comma,
    Equals,
    LBrace,
    RBrace,
    LBracket,
    RBracket,
    ArrowSolid,     // ->
    ArrowDashed,    // -->
    ArrowBi,        // <->
    ArrowInherit,   // --|>
    ArrowCompose,   // *->
    ArrowAggregate, // o->
    ArrowLine,      // --
    Newline,
    Eof,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Token {
    pub kind: TokenKind,
    pub span: Span,
}

pub fn tokenize(source: &str) -> Result<Vec<Token>, Diagnostic> {
    let lines: Vec<&str> = source.lines().collect();
    let bytes = source.as_bytes();
    let mut tokens = Vec::new();
    let mut i = 0usize;
    let mut line = 1usize;
    let mut col = 1usize;

    let make_err = |msg: &str, l: usize, c: usize| Diagnostic {
        message: msg.to_string(),
        span: Span { line: l, col: c },
        source_line: lines.get(l.saturating_sub(1)).copied().unwrap_or("").to_string(),
    };

    while i < bytes.len() {
        let b = bytes[i];

        if b == b' ' || b == b'\t' || b == b'\r' {
            i += 1;
            col += 1;
            continue;
        }

        if b == b'\n' {
            tokens.push(Token {
                kind: TokenKind::Newline,
                span: Span { line, col },
            });
            i += 1;
            line += 1;
            col = 1;
            continue;
        }

        // Line comments: // (keep # free for UML protected visibility in class blocks!)
        if b == b'/' && i + 1 < bytes.len() && bytes[i + 1] == b'/' {
            while i < bytes.len() && bytes[i] != b'\n' {
                i += 1;
            }
            continue;
        }

        let start_span = Span { line, col };

        // Multi-char connectors (longest match first)
        if source[i..].starts_with("--|>") {
            tokens.push(Token { kind: TokenKind::ArrowInherit, span: start_span });
            i += 4; col += 4; continue;
        }
        if source[i..].starts_with("<->") {
            tokens.push(Token { kind: TokenKind::ArrowBi, span: start_span });
            i += 3; col += 3; continue;
        }
        if source[i..].starts_with("-->") {
            tokens.push(Token { kind: TokenKind::ArrowDashed, span: start_span });
            i += 3; col += 3; continue;
        }
        if source[i..].starts_with("*->") {
            tokens.push(Token { kind: TokenKind::ArrowCompose, span: start_span });
            i += 3; col += 3; continue;
        }
        if source[i..].starts_with("o->") {
            tokens.push(Token { kind: TokenKind::ArrowAggregate, span: start_span });
            i += 3; col += 3; continue;
        }
        if source[i..].starts_with("->") {
            tokens.push(Token { kind: TokenKind::ArrowSolid, span: start_span });
            i += 2; col += 2; continue;
        }
        if source[i..].starts_with("--") {
            tokens.push(Token { kind: TokenKind::ArrowLine, span: start_span });
            i += 2; col += 2; continue;
        }

        match b {
            b':' => { tokens.push(Token { kind: TokenKind::Colon, span: start_span }); i += 1; col += 1; continue; }
            b',' => { tokens.push(Token { kind: TokenKind::Comma, span: start_span }); i += 1; col += 1; continue; }
            b'=' => { tokens.push(Token { kind: TokenKind::Equals, span: start_span }); i += 1; col += 1; continue; }
            b'{' => { tokens.push(Token { kind: TokenKind::LBrace, span: start_span }); i += 1; col += 1; continue; }
            b'}' => { tokens.push(Token { kind: TokenKind::RBrace, span: start_span }); i += 1; col += 1; continue; }
            b'[' => { tokens.push(Token { kind: TokenKind::LBracket, span: start_span }); i += 1; col += 1; continue; }
            b']' => { tokens.push(Token { kind: TokenKind::RBracket, span: start_span }); i += 1; col += 1; continue; }
            b'"' => {
                i += 1;
                col += 1;
                let mut val = String::new();
                let mut closed = false;
                while i < bytes.len() {
                    let ch = source[i..].chars().next().unwrap();
                    if ch == '"' {
                        i += 1; col += 1; closed = true; break;
                    }
                    if ch == '\\' && i + 1 < bytes.len() {
                        let next = source[i + 1..].chars().next().unwrap();
                        val.push(match next {
                            'n' => '\n',
                            't' => '\t',
                            '"' => '"',
                            '\\' => '\\',
                            other => other,
                        });
                        i += 1 + next.len_utf8();
                        col += 2;
                        continue;
                    }
                    if ch == '\n' {
                        return Err(make_err("Unterminated string literal", start_span.line, start_span.col));
                    }
                    val.push(ch);
                    i += ch.len_utf8();
                    col += 1;
                }
                if !closed {
                    return Err(make_err("Unterminated string literal", start_span.line, start_span.col));
                }
                tokens.push(Token { kind: TokenKind::Str(val), span: start_span });
                continue;
            }
            _ => {}
        }

        let ch = source[i..].chars().next().unwrap();
        if is_ident_start(ch) {
            let start_i = i;
            while i < bytes.len() {
                if source[i..].starts_with("--|>")
                    || source[i..].starts_with("<->")
                    || source[i..].starts_with("-->")
                    || source[i..].starts_with("*->")
                    || source[i..].starts_with("o->")
                    || source[i..].starts_with("->")
                    || source[i..].starts_with("--")
                {
                    break;
                }
                let c = source[i..].chars().next().unwrap();
                if is_ident_continue(c) {
                    i += c.len_utf8();
                    col += 1;
                } else {
                    break;
                }
            }
            tokens.push(Token {
                kind: TokenKind::Ident(source[start_i..i].to_string()),
                span: start_span,
            });
            continue;
        }

        return Err(make_err(
            &format!("Unexpected character '{ch}'"),
            start_span.line,
            start_span.col,
        ));
    }

    tokens.push(Token {
        kind: TokenKind::Eof,
        span: Span { line, col },
    });
    Ok(tokens)
}

fn is_ident_start(c: char) -> bool {
    c.is_alphanumeric() || matches!(c, '_' | '+' | '-' | '#' | '~' | '@' | '$')
}

fn is_ident_continue(c: char) -> bool {
    c.is_alphanumeric() || matches!(c, '_' | '-' | '.' | '(' | ')' | '<' | '>' | '?' | '/' | '+' | '#')
}
