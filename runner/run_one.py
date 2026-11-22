"""Run one Hermes agent task in an isolated HERMES_HOME. Prints one JSON line."""
import json, os, sys, time

def main():
    spec = json.loads(sys.argv[1])
    os.environ["HERMES_HOME"] = spec["hermesHome"]   # must be set before importing hermes
    os.chdir(spec["workspace"])
    from run_agent import AIAgent

    toolsets = spec["toolsets"]

    # Preload mode mirrors `hermes -s <skill>`: the skill text goes into the system prompt up front.
    # Discover mode leaves the skill installed in HERMES_HOME for the agent to find with skill_view.
    preload_text, preloaded = None, []
    if spec.get("preloadSkills"):
        from agent.skill_commands import build_preloaded_skills_prompt
        preload_text, preloaded, missing = build_preloaded_skills_prompt(spec["preloadSkills"])
        if missing:
            raise SystemExit(f"skills not found in HERMES_HOME: {missing}")
    agent = AIAgent(
        model=spec["model"], provider="openai", base_url="https://api.openai.com/v1",
        api_key=os.environ["OPENAI_API_KEY"], enabled_toolsets=toolsets,
        quiet_mode=True, skip_memory=not spec.get("memory"), skip_context_files=True,
        skip_background_review=True, max_iterations=spec.get("maxIterations", 15),
        cwd=spec["workspace"], ephemeral_system_prompt=preload_text,
    )
    t0 = time.time()
    out = agent.run_conversation(spec["prompt"])
    out["duration_s"] = round(time.time() - t0, 2)
    out["toolsets"] = toolsets
    out["preloaded_skills"] = preloaded
    print("__RESULT__" + json.dumps(out, default=str))

if __name__ == "__main__":
    main()
