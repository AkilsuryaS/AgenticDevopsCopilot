from app.agents.state import AgentState
from app.core.llm import get_llm
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
import json


def generate_patch_node(state: AgentState) -> dict:
    """
    Generates concrete, repo-specific code patches from the risk report.
    """
    print("--- Generating Patches ---")

    llm = get_llm()

    prompt = ChatPromptTemplate.from_template("""
You are a senior DevOps engineer. Based on the Risk Report below, generate concrete code patches.

Risk Report:
{report}

Rules:
- Only produce patches for issues explicitly identified in the report
- Each patch must contain the corrected file content (not just a diff)
- Use realistic, production-quality fixes
- Do NOT make up issues that aren't in the report

Output a JSON array (raw JSON only, no markdown fencing) where each item has:
  "path"          - relative file path
  "explanation"   - one-sentence description of what was fixed
  "content"       - the full corrected file content (or the corrected snippet if the file is large)
""")

    chain = prompt | llm | StrOutputParser()

    try:
        raw = chain.invoke({"report": state.get("risk_report", "")})
        clean = raw.replace("```json", "").replace("```", "").strip()
        patches = json.loads(clean)
        if not isinstance(patches, list):
            patches = []
    except Exception as e:
        print(f"Error generating patches: {e}")
        patches = []

    return {
        "proposed_patches": patches,
        "next_step": "end",
    }
