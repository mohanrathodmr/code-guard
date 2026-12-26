"use strict";
/* CodeGuard modular build — classic scripts, no bundler, no CDN. */
(function(g){
/* assets/js/rules.js — rule definitions + labelled sample data */
const RULES = [
  { id:"aws-key", name:"Hardcoded AWS access key", severity:"critical", pattern:"AKIA[0-9A-Z]{16}",
    why:"AWS access key IDs in code can be harvested by bots within minutes of a public push.",
    fix:"Revoke the key in AWS IAM, move credentials to environment variables / IAM roles, and purge it from git history." },
  { id:"github-token", name:"Hardcoded GitHub token", severity:"critical", pattern:"(ghp_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{30,})",
    why:"A GitHub token in code gives anyone who reads it access to your repositories.",
    fix:"Revoke the token in GitHub settings, use a secrets manager or CI secret, and purge git history." },
  { id:"openai-key", name:"Hardcoded OpenAI-style API key", severity:"critical", pattern:"sk-(proj-)?[A-Za-z0-9_-]{20,}",
    why:"API keys in frontend or repo code can be copied and billed to your account.",
    fix:"Rotate the key, call the API from your backend, and read the key from an environment variable." },
  { id:"private-key", name:"Private key material in code", severity:"critical", pattern:"-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----",
    why:"A committed private key compromises every system that trusts it.",
    fix:"Revoke/rotate the key pair, store keys outside the repo, and add *.pem to .gitignore." },
  { id:"generic-secret", name:"Hardcoded password / secret assignment", severity:"high",
    pattern:"(password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token)\\s*[:=]\\s*[\"'][^\"'\\s]{6,}[\"']",
    why:"Secrets written directly in source code leak with the repo, screenshots and backups.",
    fix:"Read it from an environment variable (process.env / os.environ) and rotate the exposed value." },
  { id:"eval", name:"Use of eval()", severity:"high", pattern:"\\beval\\s*\\(",
    why:"eval() executes arbitrary strings as code — a classic injection sink.",
    fix:"Replace with JSON.parse, a lookup table, or a proper parser. Never eval user input." },
  { id:"sql-concat", name:"SQL query built by string concatenation", severity:"high",
    pattern:"(SELECT|INSERT INTO|UPDATE|DELETE FROM)[^\"'\\n]*[\"']\\s*(\\+|\\$\\{)|[\"'][^\"'\\n]*(SELECT|INSERT INTO|UPDATE|DELETE FROM)[^\"'\\n]*[\"']\\s*(\\+|\\$\\{)",
    why:"Concatenating input into SQL enables SQL injection.",
    fix:"Use parameterised queries / prepared statements with placeholders, never string building." },
  { id:"shell-concat", name:"Shell command built by concatenation", severity:"high",
    pattern:"(exec|execSync|spawn|system|popen)\\s*\\([^)\\n]*(\\+|\\$\\{|%\\s*\\()",
    why:"Building shell commands from variables enables command injection.",
    fix:"Use argument arrays (execFile/spawn with args) and validate input against an allowlist." },
  { id:"unsafe-deser", name:"Unsafe deserialization", severity:"high",
    pattern:"(pickle\\.loads?|yaml\\.load\\s*\\((?![^)\\n]*SafeLoader)|unserialize\\s*\\(|Marshal\\.load|ObjectInputStream|readObject\\s*\\()",
    why:"Deserializing untrusted data can lead to remote code execution.",
    fix:"Use safe formats (JSON) or safe loaders (yaml.safe_load); never unpickle untrusted input." },
  { id:"innerhtml", name:"innerHTML assignment (XSS risk)", severity:"medium", pattern:"\\.innerHTML\\s*\\+?=",
    why:"Assigning unsanitised HTML enables cross-site scripting (XSS).",
    fix:"Use textContent for text, or sanitise with a trusted library before inserting HTML." },
  { id:"dangerous-html", name:"dangerouslySetInnerHTML (XSS risk)", severity:"medium", pattern:"dangerouslySetInnerHTML",
    why:"React's escape hatch bypasses its XSS protection.",
    fix:"Render text normally, or sanitise the HTML first and document why it is safe." },
  { id:"document-write", name:"document.write()", severity:"medium", pattern:"document\\.write(ln)?\\s*\\(",
    why:"document.write can inject markup and blocks page parsing; with user input it is an XSS sink.",
    fix:"Create DOM nodes with createElement/textContent instead." },
  { id:"weak-hash", name:"Weak hash function (MD5/SHA1)", severity:"low",
    pattern:"(createHash\\s*\\(\\s*[\"'](md5|sha1)[\"']|hashlib\\.(md5|sha1)\\s*\\(|MessageDigest\\.getInstance\\s*\\(\\s*\"(MD5|SHA1)\")",
    why:"MD5 and SHA1 are broken for security purposes and too fast for passwords.",
    fix:"Use SHA-256+ for integrity and bcrypt/argon2/scrypt for passwords." },
  { id:"high-entropy-string", name:"High-entropy string (possible unknown-format secret)", severity:"high",
    pattern:"Shannon entropy >= 4.5 bits/char, length >= 20, >= 3 character classes (see docs/METHOD.md)",
    why:"Random-looking strings are often generated secrets in a format no pattern rule knows. It can also be a hash, ID or test fixture — check before acting.",
    fix:"If it is a real secret: rotate it and move it to an environment variable. If it is a harmless hash/ID/fixture, note that and ignore this finding." },
  { id:"http-url", name:"Plain http:// URL", severity:"low", pattern:"http://(?!localhost|127\\.0\\.0\\.1|www\\.w3\\.org)[A-Za-z0-9.-]+",
    why:"Plain HTTP sends data unencrypted and can be intercepted or modified in transit.",
    fix:"Use https:// everywhere, including API endpoints and asset URLs." }
];

const RECOMMENDED_GITIGNORE = [".env",".env.*","!.env.example","node_modules/","*.pem","*.key","id_rsa*",
  ".DS_Store","dist/","build/","__pycache__/","*.pyc",".venv/","coverage/","*.log",".idea/",".vscode/"];

const SAMPLE_FILES = [
  { name: "config.js", content:
`// SAMPLE FILE — every secret below is FAKE, for testing the scanner only.
const AWS_KEY = "AKIAIOSFODNN7EXAMPLE";
const githubToken = "ghp_1234567890abcdefghij1234567890abcdef";
const openaiKey = "sk-proj-FAKEFAKEFAKEFAKEFAKEFAKE1234";
const dbPassword = "superSecret123";

function render(userInput) {
  document.getElementById("out").innerHTML = userInput;
  eval(userInput);
  document.write(userInput);
}
const api = "http://api.example.com/v1/users";
const query = "SELECT * FROM users WHERE id = " + userId;
const sessionSeed = "xK9mQ2vLp7RtYw4ZbN8sHd3Fg6Jc"; // fake, high-entropy sample` },
  { name: "server.py", content:
`# SAMPLE FILE — fake values only, for testing.
import pickle, hashlib, os
password = "hunter2secret"
data = pickle.loads(request_body)
digest = hashlib.md5(data).hexdigest()
os.system("ping " + host)` }
];


  g.CG = g.CG || {}; Object.assign(g.CG, { RULES, RECOMMENDED_GITIGNORE, SAMPLE_FILES });
  if (typeof module !== "undefined" && module.exports) module.exports = { RULES, RECOMMENDED_GITIGNORE, SAMPLE_FILES };
})(typeof globalThis !== "undefined" ? globalThis : this);
