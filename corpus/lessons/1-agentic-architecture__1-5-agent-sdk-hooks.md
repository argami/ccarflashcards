* [1.1 Agentic Loops](https://aicertguides.com/learn/1-agentic-architecture/1-1-agentic-loops)
* [1.2 Multi-Agent Orchestration](https://aicertguides.com/learn/1-agentic-architecture/1-2-orchestration-patterns)
* [1.3 Subagent Invocation and Context Passing](https://aicertguides.com/learn/1-agentic-architecture/1-3-subagent-invocation-context)
* [1.4 Workflow Enforcement and Handoff](https://aicertguides.com/learn/1-agentic-architecture/1-4-workflow-enforcement-handoff)
* [1.5 Agent SDK Hooks](https://aicertguides.com/learn/1-agentic-architecture/1-5-agent-sdk-hooks)
* [1.6 Task Decomposition Strategies](https://aicertguides.com/learn/1-agentic-architecture/1-6-task-decomposition)
* [1.7 Session State and Resumption](https://aicertguides.com/learn/1-agentic-architecture/1-7-session-state-resumption)

...

# Agent SDK Hooks
## What You Need to Know
An Agent SDK hook is code that intercepts a tool call or a tool result. A tool call is the model's request to run a tool. The tool result is what the tool returns. The model's choices are probabilistic. A hook is deterministic: it applies the same rule every time, inside an otherwise probabilistic system. Hooks run between the model and the tools it calls. There, they enforce business rules and normalise data (convert it to one consistent format).
Hooks implement the programmatic enforcement described in 1.4.
This lesson uses one made-up example throughout: the customer support agent of a logistics company, like the one the build exercise builds. Its tools find customers and orders, track deliveries, issue refunds, approve discounts and transfer funds. The company collects payment on delivery and transfers those funds to the sender, sometimes in another country. Some of its rules must apply every time. Its data arrives from three tools in three different formats.

...

## Build Exercise
### Implement Agent SDK Hooks for Normalisation and Policy Enforcement
You should see: Two callbacks: a PreToolUse hook on transfer_funds that denies until session state records a passing AML check, and a PostToolUse hook on aml_check that sets that state.
Stuck? Get a nudge
6. Test both hooks by attempting to trigger the blocked operations and verify they are prevented before execution
Why: Testing confirms that the hooks provide deterministic enforcement.

...

## Sources
* [CCAR-F Exam Guide v1.0: Task Statement 1.5](https://everpath-course-content.s3-accelerate.amazonaws.com/instructor%2F6nizmqk8tpzpfjvt6qmmav7rh%2Fpublic%2F1783542750%2FClaude+Certified+Architect+%E2%80%93+Foundations+Exam+Guide.pdf=7) — Anthropic
* [Anthropic: Agent SDK Hooks](https://code.claude.com/docs/en/agent-sdk/hooks) — Anthropic