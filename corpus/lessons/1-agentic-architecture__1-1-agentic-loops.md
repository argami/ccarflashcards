* [1.1 Agentic Loops](https://aicertguides.com/learn/1-agentic-architecture/1-1-agentic-loops)
* [1.2 Multi-Agent Orchestration](https://aicertguides.com/learn/1-agentic-architecture/1-2-orchestration-patterns)
* [1.3 Subagent Invocation and Context Passing](https://aicertguides.com/learn/1-agentic-architecture/1-3-subagent-invocation-context)
* [1.4 Workflow Enforcement and Handoff](https://aicertguides.com/learn/1-agentic-architecture/1-4-workflow-enforcement-handoff)
* [1.5 Agent SDK Hooks](https://aicertguides.com/learn/1-agentic-architecture/1-5-agent-sdk-hooks)
* [1.6 Task Decomposition Strategies](https://aicertguides.com/learn/1-agentic-architecture/1-6-task-decomposition)
* [1.7 Session State and Resumption](https://aicertguides.com/learn/1-agentic-architecture/1-7-session-state-resumption)

...

# Agentic Loops
## What You Need to Know
On its own, Claude answers one request with one response. To act, such as finding an order, it needs **tools** : functions in your code that you describe to Claude in the request. Claude does not run a tool you define. When Claude needs a tool, its response asks for the call. Your code then runs the function and returns the result to Claude. An **agent** is Claude, its tools and the code that continues this exchange.
That code is the **agentic loop** : the core execution cycle of every Claude-based agent. It is deterministic control flow, defined in code. It is not a prompt trick, a retry loop or a chatbot turn. Until Claude has finished, your code sends a request, runs any tools that Claude requests, and sends the results to Claude. The `stop_reason` field in each response says whether to run the loop again.

...

This lesson uses one made-up example throughout: an online retailer that runs an agent to answer customer messages. When a customer asks when an order will arrive, the agent must find the order and check the delivery status before it replies. An agent with a broken loop stops halfway through a task like this in production.

...

### The Three Anti-Patterns
**Anti-Pattern 3: Checking for assistant text content as a completion indicator.** The code uses `response.content[0].type == "text"` to decide that the loop is finished. Claude can return text together with `tool_use` blocks. For example, it can return "I'll now search for the customer's order history" followed by a tool call. Text in the response does not tell you whether the agent is finished.

...

### Practical Example: The Premature Termination Bug
The fix is to check `stop_reason` instead of the content type: continue on `"tool_use"` , terminate on `"end_turn"` . This check works whatever content types the response holds.

...

## Build Exercise
### Build a Multi-Tool Agent Loop
Test with a prompt that requires multiple sequential tool calls (e.g., search for a value then calculate something with it) and verify the loop continues correctly through all iterations
Why: Sequential tool calls test the full loop lifecycle — the agent must complete one tool call, receive the result, reason about it, and decide to call another tool before finally returning.
You should see: At least two tool call iterations before end_turn.
The agent searches first, uses the search result in a calculation, then returns the combined answer.
Stuck? Get a nudge
6. Add a safety iteration cap of 20 as a maximum bound (not the primary stopping mechanism) and log a warning if it triggers
Why: The exam distinguishes safety caps (acceptable as a fallback) from using caps as the primary stopping mechanism (an anti-pattern). Your cap should never trigger in normal operation.
You should see: A MAX_ITERATIONS constant, a counter that increments each loop, and a warning log if the cap is hit. Normal queries should terminate via stop_reason well before reaching 20.
Stuck? Get a nudge

...

## Sources
* [CCAR-F Exam Guide v1.0: Task Statement 1.1](https://everpath-course-content.s3-accelerate.amazonaws.com/instructor%2F6nizmqk8tpzpfjvt6qmmav7rh%2Fpublic%2F1783542750%2FClaude+Certified+Architect+%E2%80%93+Foundations+Exam+Guide.pdf=5) — Anthropic