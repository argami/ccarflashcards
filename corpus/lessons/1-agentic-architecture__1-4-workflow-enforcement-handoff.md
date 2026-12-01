* [1.1 Agentic Loops](https://aicertguides.com/learn/1-agentic-architecture/1-1-agentic-loops)
* [1.2 Multi-Agent Orchestration](https://aicertguides.com/learn/1-agentic-architecture/1-2-orchestration-patterns)
* [1.3 Subagent Invocation and Context Passing](https://aicertguides.com/learn/1-agentic-architecture/1-3-subagent-invocation-context)
* [1.4 Workflow Enforcement and Handoff](https://aicertguides.com/learn/1-agentic-architecture/1-4-workflow-enforcement-handoff)
* [1.5 Agent SDK Hooks](https://aicertguides.com/learn/1-agentic-architecture/1-5-agent-sdk-hooks)
* [1.6 Task Decomposition Strategies](https://aicertguides.com/learn/1-agentic-architecture/1-6-task-decomposition)
* [1.7 Session State and Resumption](https://aicertguides.com/learn/1-agentic-architecture/1-7-session-state-resumption)

...

# Workflow Enforcement and Handoff
## What You Need to Know
Some agent workflows have steps that must run in a set order. Prompt-based guidance sets that order with a system prompt instruction, such as "Always verify the customer's identity before processing a refund". Programmatic enforcement sets it in code: hooks, prerequisite gates or code-level checks that block downstream tools (the tools that run later) until their prerequisites complete.
A hook is code that intercepts a tool call or a tool result (Task Statement 1.5). A prerequisite gate is a programmatic check that blocks a tool from executing until a prior condition is met. Task Statement 1.4 makes a strict distinction between the two.
This lesson uses one made-up example throughout: an online clothing shop whose support agent has `get_customer` , `lookup_order` and `process_refund` tools. Before the agent processes a refund, it must verify the customer's identity. The agent also chooses the layout of its replies. A mistake in the layout costs nothing.

### Prompt Guidance Versus Programmatic Enforcement
A prompt instruction works most of the time, perhaps in 90-95% of cases. It still has a non-zero failure rate, because the model is probabilistic. Sometimes the model skips steps, reorders them or reads the instruction loosely. A stronger system prompt, firmer instructions and few-shot examples (examples that show the correct workflow) all improve accuracy. None of them gives a deterministic guarantee.

...

### In the exam
Task Statement 1.4 covers programmatic enforcement, prerequisite gates and structured handoff. The guide's appendix scopes Agent SDK hooks to PostToolUse and tool-call interception. The subagent lifecycle events above are background reading, not exam content. Verified against the hooks reference on 16 September 2026.

...

## Sources
* [CCAR-F Exam Guide v1.0: Scenario 1, Customer Support Resolution Agent](https://everpath-course-content.s3-accelerate.amazonaws.com/instructor%2F6nizmqk8tpzpfjvt6qmmav7rh%2Fpublic%2F1783542750%2FClaude+Certified+Architect+%E2%80%93+Foundations+Exam+Guide.pdf=3) — Anthropic
* [CCAR-F Exam Guide v1.0: Task Statement 1.4](https://everpath-course-content.s3-accelerate.amazonaws.com/instructor%2F6nizmqk8tpzpfjvt6qmmav7rh%2Fpublic%2F1783542750%2FClaude+Certified+Architect+%E2%80%93+Foundations+Exam+Guide.pdf=7) — Anthropic