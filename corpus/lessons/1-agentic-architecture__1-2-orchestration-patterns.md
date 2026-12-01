* [1.1 Agentic Loops](https://aicertguides.com/learn/1-agentic-architecture/1-1-agentic-loops)
* [1.2 Multi-Agent Orchestration](https://aicertguides.com/learn/1-agentic-architecture/1-2-orchestration-patterns)
* [1.3 Subagent Invocation and Context Passing](https://aicertguides.com/learn/1-agentic-architecture/1-3-subagent-invocation-context)
* [1.4 Workflow Enforcement and Handoff](https://aicertguides.com/learn/1-agentic-architecture/1-4-workflow-enforcement-handoff)
* [1.5 Agent SDK Hooks](https://aicertguides.com/learn/1-agentic-architecture/1-5-agent-sdk-hooks)
* [1.6 Task Decomposition Strategies](https://aicertguides.com/learn/1-agentic-architecture/1-6-task-decomposition)
* [1.7 Session State and Resumption](https://aicertguides.com/learn/1-agentic-architecture/1-7-session-state-resumption)

...

# Multi-Agent Orchestration
## What You Need to Know
Multi-agent orchestration is several Claude agents working together on one complex task. A **coordinator** agent receives the task and splits it into parts. **Subagents** each handle one specialised task, such as web search, document analysis, synthesis (combining the findings into one account) or report generation. In the **hub-and-spoke** pattern, the coordinator is the hub (the centre) and the subagents are the spokes.

...

This lesson uses one made-up example throughout: a bank whose strategy team has a research system. The team wants a report on why customers close their accounts. The system has a coordinator and the four subagents above.

### Hub-and-Spoke Architecture
The coordinator receives the initial task and decomposes it. It decides which subagents to invoke and passes context to them. It aggregates their results, handles errors, and routes information between them. Each subagent receives instructions from the coordinator and returns results to it.

...

Key Concept
The basic architectural constraint of hub-and-spoke orchestration is this: all communication between subagents routes through the coordinator.

...

### Coordinator Responsibilities
**1. Dynamic subagent selection.** The coordinator analyses what a query requires and selects only the subagents it needs. A simple factual question might need only web search, not the full chain of research, analysis and synthesis. A coordinator that routes every query through every subagent wastes time and resources. If an analyst asks only for the central bank's current interest rate, the coordinator invokes the web search subagent alone.

...

## Build Exercise
### Build a Hub-and-Spoke Research Coordinator
1. Create a coordinator agent that accepts a broad research topic as input
Why: The coordinator is the central hub in hub-and-spoke architecture. The exam tests whether you understand that the coordinator owns task decomposition, subagent selection, and result aggregation — not the subagents.
You should see: A coordinator function that accepts a topic string and returns a structured research report.

...

## Sources
* [CCAR-F Exam Guide v1.0: Scenario 3, Multi-Agent Research System](https://everpath-course-content.s3-accelerate.amazonaws.com/instructor%2F6nizmqk8tpzpfjvt6qmmav7rh%2Fpublic%2F1783542750%2FClaude+Certified+Architect+%E2%80%93+Foundations+Exam+Guide.pdf=4) — Anthropic
* [CCAR-F Exam Guide v1.0: Task Statement 1.2](https://everpath-course-content.s3-accelerate.amazonaws.com/instructor%2F6nizmqk8tpzpfjvt6qmmav7rh%2Fpublic%2F1783542750%2FClaude+Certified+Architect+%E2%80%93+Foundations+Exam+Guide.pdf=6) — Anthropic