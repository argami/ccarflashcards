* [1.1 Agentic Loops](https://aicertguides.com/learn/1-agentic-architecture/1-1-agentic-loops)
* [1.2 Multi-Agent Orchestration](https://aicertguides.com/learn/1-agentic-architecture/1-2-orchestration-patterns)
* [1.3 Subagent Invocation and Context Passing](https://aicertguides.com/learn/1-agentic-architecture/1-3-subagent-invocation-context)
* [1.4 Workflow Enforcement and Handoff](https://aicertguides.com/learn/1-agentic-architecture/1-4-workflow-enforcement-handoff)
* [1.5 Agent SDK Hooks](https://aicertguides.com/learn/1-agentic-architecture/1-5-agent-sdk-hooks)
* [1.6 Task Decomposition Strategies](https://aicertguides.com/learn/1-agentic-architecture/1-6-task-decomposition)
* [1.7 Session State and Resumption](https://aicertguides.com/learn/1-agentic-architecture/1-7-session-state-resumption)

...

# Subagent Invocation and Context Passing
Learn this interactively Concept Check | Build Coach

## What You Need to Know
A **coordinator** is the agent that runs a multi-agent task and gives parts of it to **subagents** . Invocation is how the coordinator starts a subagent. Context passing is how the coordinator gives that subagent the information it needs. Task Statement 1.3 covers these mechanics. If 1.2 taught you the architecture, 1.3 teaches you how the parts connect.
This lesson uses one example throughout, based on the exam guide's multi-agent research system. A consulting firm uses the system to write research reports for its clients. The current report is about the solar industry. The system's coordinator spawns three subagents. A web search subagent finds information online and returns results with URLs and titles. A document analysis subagent reads documents and returns analysis with page references.

...

### Context Passing
**Rule 2: Use structured data that separates content from metadata.** Content is the claim, the fact or the analysis. Metadata says where the content came from: source URL, document name, page number. A downstream agent can attribute a claim to a source only if the coordinator passes that metadata with the claim. When a coordinator compresses findings for the next agent and removes the link between each claim and its source, the attribution is lost.

...

### When Attribution Fails
In the research system, both research subagents return well-sourced work: URLs and titles from web search, page references from document analysis. The coordinator passes the content of both to the synthesis subagent but removes the metadata: no source URLs, document names or page numbers. The synthesis subagent writes an excellent report with no source attribution.

...

## Sources
* [Introduction to Subagents: What are subagents? (Claude Academy)](https://academy.claude.com/courses/introduction-to-subagents/what-are-subagents) — Anthropic
* [CCAR-F Exam Guide v1.0: Task Statement 1.3](https://everpath-course-content.s3-accelerate.amazonaws.com/instructor%2F6nizmqk8tpzpfjvt6qmmav7rh%2Fpublic%2F1783542750%2FClaude+Certified+Architect+%E2%80%93+Foundations+Exam+Guide.pdf=6) — Anthropic