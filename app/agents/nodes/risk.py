from app.agents.state import AgentState
from app.core.llm import get_llm
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser

# Files most likely to contain security issues — prioritised first
PRIORITY_EXTENSIONS = {".yml", ".yaml", ".json", ".env", ".sh", ".tf", ".toml"}
PRIORITY_NAMES = {
    "dockerfile", "docker-compose.yml", "docker-compose.yaml",
    "requirements.txt", "package.json", "pyproject.toml",
    ".env", ".env.example", "makefile",
}
MAX_CONTEXT_CHARS = 24_000  # stay well within typical LLM context limits


def _build_file_context(file_contents: list[dict]) -> str:
    """
    Select and format the most security-relevant files as a string block.
    Priority: known-dangerous file names → security-relevant extensions → remaining files.
    Truncates to MAX_CONTEXT_CHARS to avoid token overflow.
    """
    priority, secondary, rest = [], [], []

    for f in file_contents:
        name = f["path"].split("/")[-1].lower()
        if name in PRIORITY_NAMES or f["path"].lower().endswith("dockerfile"):
            priority.append(f)
        elif f.get("extension", "") in PRIORITY_EXTENSIONS:
            secondary.append(f)
        else:
            rest.append(f)

    ordered = priority + secondary + rest
    chunks = []
    total = 0

    for f in ordered:
        header = f"\n\n### File: {f['path']}\n```{f.get('extension', '').lstrip('.')}\n"
        body = f["content"][:4000]  # cap each file at 4k chars
        footer = "\n```"
        entry = header + body + footer
        if total + len(entry) > MAX_CONTEXT_CHARS:
            break
        chunks.append(entry)
        total += len(entry)

    return "".join(chunks) if chunks else "(no file content available)"


def assess_risk_node(state: AgentState) -> dict:
    """
    Generates a repo-specific Risk Assessment Report using actual file contents.
    """
    print("--- Assessing Risk ---")

    file_contents = state.get("file_contents", [])
    repo_structure = state.get("repo_structure", {})
    repo_path = state.get("repo_path", "unknown")

    file_context = _build_file_context(file_contents)

    llm = get_llm()

    prompt = ChatPromptTemplate.from_template("""
You are a senior DevOps security engineer performing a real code review.

Repository: {repo_path}

File Tree:
{structure}

Actual File Contents:
{file_context}

---
Task:
Analyse the files above and produce a **specific, evidence-based** Risk Assessment Report.

For EVERY finding you must:
- Name the exact file and line/snippet where the issue was found
- Classify severity: Critical / High / Medium / Low
- Explain why it is a risk
- Suggest a concrete fix

Cover at minimum:
1. Hardcoded secrets or credentials
2. Vulnerable or unpinned dependencies
3. Docker / container misconfigurations
4. CI/CD pipeline security gaps
5. Exposed ports, overly permissive CORS, missing auth
6. Any other risks visible in the code

Format the output as well-structured Markdown.
Do NOT give generic advice — every point must be backed by something you actually see in the code above.
""")

    chain = prompt | llm | StrOutputParser()

    report = chain.invoke({
        "repo_path": repo_path,
        "structure": str(repo_structure),
        "file_context": file_context,
    })

    return {
        "risk_report": report,
        "manifest_findings": [],
        "next_step": "patch",
    }
