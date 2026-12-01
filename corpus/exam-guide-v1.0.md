Claude Certified Architect – Foundations
Exam Guide
Version 1.0  ·  Effective July 2026  ·  Exam code: CCAR-F  ·  This guide is subject to change without notice.
1. About This Certification
The Claude Certiﬁed Architect – Foundations certiﬁcation validates that practitioners can make
informed decisions about tradeoffs when implementing real-world solutions with Claude. This exam
tests foundational knowledge across Claude Code, the Claude Agent SDK, the Claude API, and Model
Context Protocol (MCP), the core technologies used to build production-grade applications with
Claude.
Questions on this exam are grounded in realistic scenarios drawn from actual customer use cases,
including building agentic systems for customer support, designing multi-agent research pipelines,
integrating Claude Code into CI/CD workﬂows, building developer productivity tools, and extracting
structured data from unstructured documents. Candidates must demonstrate not only conceptual
knowledge but practical judgment about architecture, conﬁguration, and tradeoffs in production
deployments.
This guide is the authoritative reference for candidates preparing to sit the exam. It describes the
exam content, lists the domains and task statements tested, provides sample questions, and
recommends preparation strategies. Read it in full before scheduling your exam.
2. Intended Audience
The ideal candidate for this certiﬁcation is a solution architect who designs and implements
production applications with Claude. This candidate has hands-on experience with:
•Building agentic applications using the Claude Agent SDK, including multi-agent orchestration,
subagent delegation, tool integration, and lifecycle hooks
•Conﬁguring and customizing Claude Code for team workﬂows using CLAUDE.md ﬁles, Agent Skills,
MCP server integrations, and plan mode
•Designing Model Context Protocol (MCP) tool and resource interfaces for backend system
integration
•Engineering prompts that produce reliable structured output, leveraging JSON schemas, few-shot
examples, and extraction patterns
Claude Certification ProgramExam guide
•Managing context windows effectively across long documents, multi-turn conversations, and multi-
agent handoffs
•Integrating Claude into CI/CD pipelines for automated code review, test generation, and pull request
feedback
•Making sound escalation and reliability decisions, including error handling, human-in-the-loop
workﬂows, and self-evaluation patterns
The candidate typically has 6+ months of practical experience building with Claude APIs, Agent SDK,
Claude Code, and MCP, understanding both the capabilities and limitations of large language models in
production environments.
3. Exam Details at a Glance
CredentialClaude Certiﬁed Architect – Foundations
Exam codeCCAR-F
Number of items60
Item formatMultiple-choice and multiple-response items; each item states how many
responses to select
Exam structure4 scenarios drawn from a bank of 6
Time limit120 minutes
DeliveryProctored: online proctored and/or test center, per program policy
Passing scoreScaled score of 720 on a scale of 100–1,000
Exam fee$125 USD
Validity period12 months from the date the credential is awarded
Result reportingPass/fail with scaled score (100–1,000), plus percent-correct by domain on
the score report
Claude Certification ProgramExam guide
4. Exam Content Outline (Blueprint)
The exam blueprint deﬁnes the content domains measured and the approximate weight of each
domain on the exam. Weights reﬂect the relative importance of each domain to competent
performance as determined through the job task analysis. The percentages indicate the approximate
proportion of scored items drawn from each domain.
DomainContent DomainWeight
1Agentic Architecture & Orchestration27%
2Tool Design & MCP Integration18%
3Claude Code Conﬁguration & Workﬂows20%
4Prompt Engineering & Structured Output20%
5Context Management & Reliability15%
| Total100%
5. Exam Scenarios
The exam uses scenario-based questions. Each scenario presents a realistic production context that
frames a set of questions. During the exam, 4 scenarios are presented and picked at random from the
full set of the 6 scenarios below.
Scenario 1: Customer Support Resolution Agent
You are building a customer support resolution agent using the Claude Agent SDK. The agent handles
high-ambiguity requests like returns, billing disputes, and account issues. It has access to your
backend systems through custom Model Context Protocol (MCP) tools (get_customer, lookup_order,
process_refund, escalate_to_human). Your target is 80%+ ﬁrst-contact resolution while knowing when
to escalate.
Primary domains: Agentic Architecture & Orchestration, Tool Design & MCP Integration, Context
Management & Reliability
Scenario 2: Code Generation with Claude Code
Claude Certification ProgramExam guide
You are using Claude Code to accelerate software development. Your team uses it for code generation,
refactoring, debugging, and documentation. You need to integrate it into your development workﬂow
with custom slash commands, CLAUDE.md conﬁgurations, and understand when to use plan mode vs
direct execution.
Primary domains: Claude Code Conﬁguration & Workﬂows, Context Management & Reliability
Scenario 3: Multi-Agent Research System
You are building a multi-agent research system using the Claude Agent SDK. A coordinator agent
delegates to specialized subagents: one searches the web, one analyzes documents, one synthesizes
ﬁndings, and one generates reports. The system researches topics and produces comprehensive,
cited reports.
Primary domains: Agentic Architecture & Orchestration, Tool Design & MCP Integration, Context
Management & Reliability
Scenario 4: Developer Productivity with Claude
You are building developer productivity tools using the Claude Agent SDK. The agent helps engineers
explore unfamiliar codebases, understand legacy systems, generate boilerplate code, and automate
repetitive tasks. It uses the built-in tools (Read, Write, Bash, Grep, Glob) and integrates with Model
Context Protocol (MCP) servers.
Primary domains: Tool Design & MCP Integration, Claude Code Conﬁguration & Workﬂows, Agentic
Architecture & Orchestration
Scenario 5: Claude Code for Continuous Integration
You are integrating Claude Code into your Continuous Integration/Continuous Deployment (CI/CD)
pipeline. The system runs automated code reviews, generates test cases, and provides feedback on
pull requests. You need to design prompts that provide actionable feedback and minimize false
positives.
Primary domains: Claude Code Conﬁguration & Workﬂows, Prompt Engineering & Structured Output
Scenario 6: Structured Data Extraction
You are building a structured data extraction system using Claude. The system extracts information
from unstructured documents, validates the output using JavaScript Object Notation (JSON)
schemas, and maintains high accuracy. It must handle edge cases gracefully and integrate with
downstream systems.
Primary domains: Prompt Engineering & Structured Output, Context Management & Reliability
Claude Certification ProgramExam guide
6. Detailed Objectives by Domain
Each domain below lists the task statements tested, with the knowledge and skills measured against
each. Exam items are written against these objectives.
Domain 1: Agentic Architecture & Orchestration
Task Statement 1.1: Design and implement agentic loops for autonomous task execution
Knowledge of:
•The agentic loop lifecycle: sending requests to Claude, inspecting stop_reason ("tool_use" vs
"end_turn"), executing requested tools, and returning results for the next iteration
•How tool results are appended to conversation history so the model can reason about the next
action
•The distinction between model-driven decision-making (Claude reasons about which tool to call
next based on context) and pre-conﬁgured decision trees or tool sequences
Skills in:
•Implementing agentic loop control ﬂow that continues when stop_reason is "tool_use" and
terminates when stop_reason is "end_turn"
•Adding tool results to conversation context between iterations so the model can incorporate new
information into its reasoning
•Avoiding anti-patterns such as parsing natural language signals to determine loop termination,
setting arbitrary iteration caps as the primary stopping mechanism, or checking for assistant text
content as a completion indicator
Task Statement 1.2: Orchestrate multi-agent systems with coordinator-subagent
patterns
Knowledge of:
•Hub-and-spoke architecture where a coordinator agent manages all inter-subagent communication,
error handling, and information routing
•How subagents operate with isolated context—they do not inherit the coordinator's conversation
history automatically
•The role of the coordinator in task decomposition, delegation, result aggregation, and deciding
which subagents to invoke based on query complexity
Claude Certification ProgramExam guide
•Risks of overly narrow task decomposition by the coordinator, leading to incomplete coverage of
broad research topics
Skills in:
•Designing coordinator agents that analyze query requirements and dynamically select which
subagents to invoke rather than always routing through the full pipeline
•Partitioning research scope across subagents to minimize duplication (e.g., assigning distinct
subtopics or source types to each agent)
•Implementing iterative reﬁnement loops where the coordinator evaluates synthesis output for gaps,
re-delegates to search and analysis subagents with targeted queries, and re-invokes synthesis until
coverage is sufﬁcient
•Routing all subagent communication through the coordinator for observability, consistent error
handling, and controlled information ﬂow
Task Statement 1.3: Conﬁgure subagent invocation, context passing, and spawning
Knowledge of:
•The Task tool as the mechanism for spawning subagents, and the requirement that allowedTools
must include "Task" for a coordinator to invoke subagents
•That subagent context must be explicitly provided in the prompt—subagents do not automatically
inherit parent context or share memory between invocations
•The AgentDeﬁnition conﬁguration including descriptions, system prompts, and tool restrictions for
each subagent type
•Fork-based session management for exploring divergent approaches from a shared analysis
baseline
Skills in:
•Including complete ﬁndings from prior agents directly in the subagent's prompt (e.g., passing web
search results and document analysis outputs to the synthesis subagent)
•Using structured data formats to separate content from metadata (source URLs, document names,
page numbers) when passing context between agents to preserve attribution
•Spawning parallel subagents by emitting multiple Task tool calls in a single coordinator response
rather than across separate turns
•Designing coordinator prompts that specify research goals and quality criteria rather than step-by-
step procedural instructions, to enable subagent adaptability
Claude Certification ProgramExam guide
Task Statement 1.4: Implement multi-step workﬂows with enforcement and handoff
patterns
Knowledge of:
•The difference between programmatic enforcement (hooks, prerequisite gates) and prompt-based
guidance for workﬂow ordering
•When deterministic compliance is required (e.g., identity veriﬁcation before ﬁnancial operations),
prompt instructions alone have a non-zero failure rate
•Structured handoff protocols for mid-process escalation that include customer details, root cause
analysis, and recommended actions
Skills in:
•Implementing programmatic prerequisites that block downstream tool calls until prerequisite steps
have completed (e.g., blocking process_refund until get_customer has returned a veriﬁed customer
ID)
•Decomposing multi-concern customer requests into distinct items, then investigating each in
parallel using shared context before synthesizing a uniﬁed resolution
•Compiling structured handoff summaries (customer ID, root cause, refund amount, recommended
action) when escalating to human agents who lack access to the conversation transcript
Task Statement 1.5: Apply Agent SDK hooks for tool call interception and data
normalization
Knowledge of:
•Hook patterns (e.g., PostToolUse) that intercept tool results for transformation before the model
processes them
•Hook patterns that intercept outgoing tool calls to enforce compliance rules (e.g., blocking refunds
above a threshold)
•The distinction between using hooks for deterministic guarantees versus relying on prompt
instructions for probabilistic compliance
Skills in:
•Implementing PostToolUse hooks to normalize heterogeneous data formats (Unix timestamps, ISO
8601, numeric status codes) from different MCP tools before the agent processes them
•Implementing tool call interception hooks that block policy-violating actions (e.g., refunds exceeding
$500) and redirect to alternative workﬂows (e.g., human escalation)
•Choosing hooks over prompt-based enforcement when business rules require guaranteed
compliance
Claude Certification ProgramExam guide
Task Statement 1.6: Design task decomposition strategies for complex workﬂows
Knowledge of:
•When to use ﬁxed sequential pipelines (prompt chaining) versus dynamic adaptive decomposition
based on intermediate ﬁndings
•Prompt chaining patterns that break reviews into sequential steps (e.g., analyze each ﬁle
individually, then run a cross-ﬁle integration pass)
•The value of adaptive investigation plans that generate subtasks based on what is discovered at
each step
Skills in:
•Selecting task decomposition patterns appropriate to the workﬂow: prompt chaining for
predictable multi-aspect reviews, dynamic decomposition for open-ended investigation tasks
•Splitting large code reviews into per-ﬁle local analysis passes plus a separate cross-ﬁle integration
pass to avoid attention dilution
•Decomposing open-ended tasks (e.g., "add comprehensive tests to a legacy codebase") by ﬁrst
mapping structure, identifying high-impact areas, then creating a prioritized plan that adapts as
dependencies are discovered
Task Statement 1.7: Manage session state, resumption, and forking
Knowledge of:
•Named session resumption using --resume <session-name> to continue a speciﬁc prior
conversation
•fork_session for creating independent branches from a shared analysis baseline to explore
divergent approaches
•The importance of informing the agent about changes to previously analyzed ﬁles when resuming
sessions after code modiﬁcations
•Why starting a new session with a structured summary is more reliable than resuming with stale
tool results
Skills in:
•Using --resume with session names to continue named investigation sessions across work sessions
•Using fork_session to create parallel exploration branches (e.g., comparing two testing strategies or
refactoring approaches from a shared codebase analysis)
•Choosing between session resumption (when prior context is mostly valid) and starting fresh with
injected summaries (when prior tool results are stale)
Claude Certification ProgramExam guide
•Informing a resumed session about speciﬁc ﬁle changes for targeted re-analysis rather than
requiring full re-exploration
Domain 2: Tool Design & MCP Integration
Task Statement 2.1: Design effective tool interfaces with clear descriptions and
boundaries
Knowledge of:
•Tool descriptions as the primary mechanism LLMs use for tool selection; minimal descriptions lead
to unreliable selection among similar tools
•The importance of including input formats, example queries, edge cases, and boundary explanations
in tool descriptions
•How ambiguous or overlapping tool descriptions cause misrouting (e.g., analyze_content vs
analyze_document with near-identical descriptions)
•The impact of system prompt wording on tool selection: keyword-sensitive instructions can create
unintended tool associations
Skills in:
•Writing tool descriptions that clearly differentiate each tool's purpose, expected inputs, outputs,
and when to use it versus similar alternatives
•Renaming tools and updating descriptions to eliminate functional overlap (e.g., renaming
analyze_content to extract_web_results with a web-speciﬁc description)
•Splitting generic tools into purpose-speciﬁc tools with deﬁned input/output contracts (e.g., splitting
a generic analyze_document into extract_data_points, summarize_content, and
verify_claim_against_source)
•Reviewing system prompts for keyword-sensitive instructions that might override well-written tool
descriptions
Task Statement 2.2: Implement structured error responses for MCP tools
Knowledge of:
•The MCP isError ﬂag pattern for communicating tool failures back to the agent
•The distinction between transient errors (timeouts, service unavailability), validation errors (invalid
input), business errors (policy violations), and permission errors
Claude Certification ProgramExam guide
•Why uniform error responses (generic "Operation failed") prevent the agent from making
appropriate recovery decisions
•The difference between retryable and non-retryable errors, and how returning structured metadata
prevents wasted retry attempts
Skills in:
•Returning structured error metadata including errorCategory (transient/validation/permission),
isRetryable boolean, and human-readable descriptions
•Including retriable: false ﬂags and customer-friendly explanations for business rule violations so the
agent can communicate appropriately
•Implementing local error recovery within subagents for transient failures, propagating to the
coordinator only errors that cannot be resolved locally along with partial results and what was
attempted
•Distinguishing between access failures (needing retry decisions) and valid empty results
(representing successful queries with no matches)
Task Statement 2.3: Distribute tools appropriately across agents and conﬁgure tool
choice
Knowledge of:
•The principle that giving an agent access to too many tools (e.g., 18 instead of 4-5) degrades tool
selection reliability by increasing decision complexity
•Why agents with tools outside their specialization tend to misuse them (e.g., a synthesis agent
attempting web searches)
•Scoped tool access: giving agents only the tools needed for their role, with limited cross-role tools
for speciﬁc high-frequency needs
•tool_choice conﬁguration options: "auto", "any", and forced tool selection ({"type": "tool", "name":
"..."})
Skills in:
•Restricting each subagent's tool set to those relevant to its role, preventing cross-specialization
misuse
•Replacing generic tools with constrained alternatives (e.g., replacing fetch_url with load_document
that validates document URLs)
•Providing scoped cross-role tools for high-frequency needs (e.g., a verify_fact tool for the synthesis
agent) while routing complex cases through the coordinator
Claude Certification ProgramExam guide
•Using tool_choice forced selection to ensure a speciﬁc tool is called ﬁrst (e.g., forcing
extract_metadata before enrichment tools), then processing subsequent steps in follow-up turns
•Setting tool_choice: "any" to guarantee the model calls a tool rather than returning conversational
text
Task Statement 2.4: Integrate MCP servers into Claude Code and agent workﬂows
Knowledge of:
•MCP server scoping: project-level (.mcp.json) for shared team tooling vs user-level (~/.claude.json)
for personal/experimental servers
•Environment variable expansion in .mcp.json (e.g., ${GITHUB_TOKEN}) for credential management
without committing secrets
•That tools from all conﬁgured MCP servers are discovered at connection time and available
simultaneously to the agent
•MCP resources as a mechanism for exposing content catalogs (e.g., issue summaries,
documentation hierarchies, database schemas) to reduce exploratory tool calls
Skills in:
•Conﬁguring shared MCP servers in project-scoped .mcp.json with environment variable expansion
for authentication tokens
•Conﬁguring personal/experimental MCP servers in user-scoped ~/.claude.json
•Enhancing MCP tool descriptions to explain capabilities and outputs in detail, preventing the agent
from preferring built-in tools (like Grep) over more capable MCP tools
•Choosing existing community MCP servers over custom implementations for standard integrations
(e.g., Jira), reserving custom servers for team-speciﬁc workﬂows
•Exposing content catalogs as MCP resources to give agents visibility into available data without
requiring exploratory tool calls
Task Statement 2.5: Select and apply built-in tools (Read, Write, Edit, Bash, Grep, Glob)
effectively
Knowledge of:
•Grep for content search (searching ﬁle contents for patterns like function names, error messages,
or import statements)
•Glob for ﬁle path pattern matching (ﬁnding ﬁles by name or extension patterns)
•Read/Write for full ﬁle operations; Edit for targeted modiﬁcations using unique text matching
Claude Certification ProgramExam guide
•When Edit fails due to non-unique text matches, using Read + Write as a fallback for reliable ﬁle
modiﬁcations
Skills in:
•Selecting Grep for searching code content across a codebase (e.g., ﬁnding all callers of a function,
locating error messages)
•Selecting Glob for ﬁnding ﬁles matching naming patterns (e.g., **/*.test.tsx)
•Using Read to load full ﬁle contents followed by Write when Edit cannot ﬁnd unique anchor text
•Building codebase understanding incrementally: starting with Grep to ﬁnd entry points, then using
Read to follow imports and trace ﬂows, rather than reading all ﬁles upfront
•Tracing function usage across wrapper modules by ﬁrst identifying all exported names, then
searching for each name across the codebase
Domain 3: Claude Code Configuration & Workflows
Task Statement 3.1: Conﬁgure CLAUDE.md ﬁles with appropriate hierarchy, scoping,
and modular organization
Knowledge of:
•The CLAUDE.md conﬁguration hierarchy: user-level (~/.claude/CLAUDE.md), project-level
(.claude/CLAUDE.md or root CLAUDE.md), and directory-level (subdirectory CLAUDE.md ﬁles)
•That user-level settings apply only to that user—instructions in ~/.claude/CLAUDE.md are not
shared with teammates via version control
•The @import syntax for referencing external ﬁles to keep CLAUDE.md modular (e.g., importing
speciﬁc standards ﬁles relevant to each package)
•.claude/rules/ directory for organizing topic-speciﬁc rule ﬁles as an alternative to a monolithic
CLAUDE.md
Skills in:
•Diagnosing conﬁguration hierarchy issues (e.g., a new team member not receiving instructions
because they're in user-level rather than project-level conﬁguration)
•Using @import to selectively include relevant standards ﬁles in each package's CLAUDE.md based
on maintainer domain knowledge
•Splitting large CLAUDE.md ﬁles into focused topic-speciﬁc ﬁles in .claude/rules/ (e.g., testing.md,
api-conventions.md, deployment.md)
Claude Certification ProgramExam guide
•Using the /memory command to verify which memory ﬁles are loaded and diagnose inconsistent
behavior across sessions
Task Statement 3.2: Create and conﬁgure custom slash commands and skills
Knowledge of:
•Project-scoped commands in .claude/commands/ (shared via version control) vs user-scoped
commands in ~/.claude/commands/ (personal)
•Skills in .claude/skills/ with SKILL.md ﬁles that support frontmatter conﬁguration including context:
fork, allowed-tools, and argument-hint
•The context: fork frontmatter option for running skills in an isolated sub-agent context, preventing
skill outputs from polluting the main conversation
•Personal skill customization: creating personal variants in ~/.claude/skills/ with different names to
avoid affecting teammates
Skills in:
•Creating project-scoped slash commands in .claude/commands/ for team-wide availability via
version control
•Using context: fork to isolate skills that produce verbose output (e.g., codebase analysis) or
exploratory context (e.g., brainstorming alternatives) from the main session
•Conﬁguring allowed-tools in skill frontmatter to restrict tool access during skill execution (e.g.,
limiting to ﬁle write operations to prevent destructive actions)
•Using argument-hint frontmatter to prompt developers for required parameters when they invoke
the skill without arguments
•Choosing between skills (on-demand invocation for task-speciﬁc workﬂows) and CLAUDE.md
(always-loaded universal standards)
Task Statement 3.3: Apply path-speciﬁc rules for conditional convention loading
Knowledge of:
•.claude/rules/ ﬁles with YAML frontmatter paths ﬁelds containing glob patterns for conditional rule
activation
•How path-scoped rules load only when editing matching ﬁles, reducing irrelevant context and token
usage
•The advantage of glob-pattern rules over directory-level CLAUDE.md ﬁles for conventions that span
multiple directories (e.g., test ﬁles spread throughout a codebase)
Claude Certification ProgramExam guide
Skills in:
•Creating .claude/rules/ ﬁles with YAML frontmatter path scoping (e.g., paths: ["terraform/**/*"]) so
rules load only when editing matching ﬁles
•Using glob patterns in path-speciﬁc rules to apply conventions to ﬁles by type regardless of
directory location (e.g., **/*.test.tsx for all test ﬁles)
•Choosing path-speciﬁc rules over subdirectory CLAUDE.md ﬁles when conventions must apply to
ﬁles spread across the codebase
Task Statement 3.4: Determine when to use plan mode vs direct execution
Knowledge of:
•Plan mode is designed for complex tasks involving large-scale changes, multiple valid approaches,
architectural decisions, and multi-ﬁle modiﬁcations
•Direct execution is appropriate for simple, well-scoped changes (e.g., adding a single validation
check to one function)
•Plan mode enables safe codebase exploration and design before committing to changes, preventing
costly rework
•The Explore subagent for isolating verbose discovery output and returning summaries to preserve
main conversation context
Skills in:
•Selecting plan mode for tasks with architectural implications (e.g., microservice restructuring,
library migrations affecting 45+ ﬁles, choosing between integration approaches with different
infrastructure requirements)
•Selecting direct execution for well-understood changes with clear scope (e.g., a single-ﬁle bug ﬁx
with a clear stack trace, adding a date validation conditional)
•Using the Explore subagent for verbose discovery phases to prevent context window exhaustion
during multi-phase tasks
•Combining plan mode for investigation with direct execution for implementation (e.g., planning a
library migration, then executing the planned approach)
Task Statement 3.5: Apply iterative reﬁnement techniques for progressive
improvement
Knowledge of:
•Concrete input/output examples as the most effective way to communicate expected
transformations when prose descriptions are interpreted inconsistently
Claude Certification ProgramExam guide
•Test-driven iteration: writing test suites ﬁrst, then iterating by sharing test failures to guide
progressive improvement
•The interview pattern: having Claude ask questions to surface considerations the developer may not
have anticipated before implementing
•When to provide all issues in a single message (interacting problems) versus ﬁxing them
sequentially (independent problems)
Skills in:
•Providing 2-3 concrete input/output examples to clarify transformation requirements when natural
language descriptions produce inconsistent results
•Writing test suites covering expected behavior, edge cases, and performance requirements before
implementation, then iterating by sharing test failures
•Using the interview pattern to surface design considerations (e.g., cache invalidation strategies,
failure modes) before implementing solutions in unfamiliar domains
•Providing speciﬁc test cases with example input and expected output to ﬁx edge case handling
(e.g., null values in migration scripts)
•Addressing multiple interacting issues in a single detailed message when ﬁxes interact, versus
sequential iteration for independent issues
Task Statement 3.6: Integrate Claude Code into CI/CD pipelines
Knowledge of:
•The -p (or --print) ﬂag for running Claude Code in non-interactive mode in automated pipelines
•--output-format json and --json-schema CLI ﬂags for enforcing structured output in CI contexts
•CLAUDE.md as the mechanism for providing project context (testing standards, ﬁxture
conventions, review criteria) to CI-invoked Claude Code
•Session context isolation: why the same Claude session that generated code is less effective at
reviewing its own changes compared to an independent review instance
Skills in:
•Running Claude Code in CI with the -p ﬂag to prevent interactive input hangs
•Using --output-format json with --json-schema to produce machine-parseable structured ﬁndings
for automated posting as inline PR comments
•Including prior review ﬁndings in context when re-running reviews after new commits, instructing
Claude to report only new or still-unaddressed issues to avoid duplicate comments
•Providing existing test ﬁles in context so test generation avoids suggesting duplicate scenarios
already covered by the test suite
Claude Certification ProgramExam guide
•Documenting testing standards, valuable test criteria, and available ﬁxtures in CLAUDE.md to
improve test generation quality and reduce low-value test output
Domain 4: Prompt Engineering & Structured Output
Task Statement 4.1: Design prompts with explicit criteria to improve precision and
reduce false positives
Knowledge of:
•The importance of explicit criteria over vague instructions (e.g., "ﬂag comments only when claimed
behavior contradicts actual code behavior" vs "check that comments are accurate")
•How general instructions like "be conservative" or "only report high-conﬁdence ﬁndings" fail to
improve precision compared to speciﬁc categorical criteria
•The impact of false positive rates on developer trust: high false positive categories undermine
conﬁdence in accurate categories
Skills in:
•Writing speciﬁc review criteria that deﬁne which issues to report (bugs, security) versus skip
(minor style, local patterns) rather than relying on conﬁdence-based ﬁltering
•Temporarily disabling high false-positive categories to restore developer trust while improving
prompts for those categories
•Deﬁning explicit severity criteria with concrete code examples for each severity level to achieve
consistent classiﬁcation
Task Statement 4.2: Apply few-shot prompting to improve output consistency and
quality
Knowledge of:
•Few-shot examples as the most effective technique for achieving consistently formatted,
actionable output when detailed instructions alone produce inconsistent results
•The role of few-shot examples in demonstrating ambiguous-case handling (e.g., tool selection for
ambiguous requests, branch-level test coverage gaps)
•How few-shot examples enable the model to generalize judgment to novel patterns rather than
matching only pre-speciﬁed cases
•The effectiveness of few-shot examples for reducing hallucination in extraction tasks (e.g., handling
informal measurements, varied document structures)
Claude Certification ProgramExam guide
Skills in:
•Creating 2-4 targeted few-shot examples for ambiguous scenarios that show reasoning for why one
action was chosen over plausible alternatives
•Including few-shot examples that demonstrate speciﬁc desired output format (location, issue,
severity, suggested ﬁx) to achieve consistency
•Providing few-shot examples distinguishing acceptable code patterns from genuine issues to
reduce false positives while enabling generalization
•Using few-shot examples to demonstrate correct handling of varied document structures (inline
citations vs bibliographies, methodology sections vs embedded details)
•Adding few-shot examples showing correct extraction from documents with varied formats to
address empty/null extraction of required ﬁelds
Task Statement 4.3: Enforce structured output using tool use and JSON schemas
Knowledge of:
•Tool use (tool_use) with JSON schemas as the most reliable approach for guaranteed schema-
compliant structured output, eliminating JSON syntax errors
•The distinction between tool_choice: "auto" (model may return text instead of calling a tool), "any"
(model must call a tool but can choose which), and forced tool selection (model must call a speciﬁc
named tool)
•That strict JSON schemas via tool use eliminate syntax errors but do not prevent semantic errors
(e.g., line items that don't sum to total, values in wrong ﬁelds)
•Schema design considerations: required vs optional ﬁelds, enum ﬁelds with "other" + detail string
patterns for extensible categories
Skills in:
•Deﬁning extraction tools with JSON schemas as input parameters and extracting structured data
from the tool_use response
•Setting tool_choice: "any" to guarantee structured output when multiple extraction schemas exist
and the document type is unknown
•Forcing a speciﬁc tool with tool_choice: {"type": "tool", "name": "extract_metadata"} to ensure a
particular extraction runs before enrichment steps
•Designing schema ﬁelds as optional (nullable) when source documents may not contain the
information, preventing the model from fabricating values to satisfy required ﬁelds
•Adding enum values like "unclear" for ambiguous cases and "other" + detail ﬁelds for extensible
categorization
Claude Certification ProgramExam guide
•Including format normalization rules in prompts alongside strict output schemas to handle
inconsistent source formatting
Task Statement 4.4: Implement validation, retry, and feedback loops for extraction
quality
Knowledge of:
•Retry-with-error-feedback: appending speciﬁc validation errors to the prompt on retry to guide the
model toward correction
•The limits of retry: retries are ineffective when the required information is simply absent from the
source document (vs format or structural errors)
•Feedback loop design: tracking which code constructs trigger ﬁndings (detected_pattern ﬁeld) to
enable systematic analysis of dismissal patterns
•The difference between semantic validation errors (values don't sum, wrong ﬁeld placement) and
schema syntax errors (eliminated by tool use)
Skills in:
•Implementing follow-up requests that include the original document, the failed extraction, and
speciﬁc validation errors for model self-correction
•Identifying when retries will be ineffective (e.g., information exists only in an external document not
provided) versus when they will succeed (format mismatches, structural output errors)
•Adding detected_pattern ﬁelds to structured ﬁndings to enable analysis of false positive patterns
when developers dismiss ﬁndings
•Designing self-correction validation ﬂows: extracting "calculated_total" alongside "stated_total" to
ﬂag discrepancies, adding "conﬂict_detected" booleans for inconsistent source data
Task Statement 4.5: Design efﬁcient batch processing strategies
Knowledge of:
•The Message Batches API: 50% cost savings, up to 24-hour processing window, no guaranteed
latency SLA
•Batch processing is appropriate for non-blocking, latency-tolerant workloads (overnight reports,
weekly audits, nightly test generation) and inappropriate for blocking workﬂows (pre-merge
checks)
•The batch API does not support multi-turn tool calling within a single request (cannot execute tools
mid-request and return results)
•custom_id ﬁelds for correlating batch request/response pairs
Claude Certification ProgramExam guide
Skills in:
•Matching API approach to workﬂow latency requirements: synchronous API for blocking pre-merge
checks, batch API for overnight/weekly analysis
•Calculating batch submission frequency based on SLA constraints (e.g., 4-hour windows to
guarantee 30-hour SLA with 24-hour batch processing)
•Handling batch failures: resubmitting only failed documents (identiﬁed by custom_id) with
appropriate modiﬁcations (e.g., chunking documents that exceeded context limits)
•Using prompt reﬁnement on a sample set before batch-processing large volumes to maximize ﬁrst-
pass success rates and reduce iterative resubmission costs
Task Statement 4.6: Design multi-instance and multi-pass review architectures
Knowledge of:
•Self-review limitations: a model retains reasoning context from generation, making it less likely to
question its own decisions in the same session
•Independent review instances (without prior reasoning context) are more effective at catching
subtle issues than self-review instructions or extended thinking
•Multi-pass review: splitting large reviews into per-ﬁle local analysis passes plus cross-ﬁle
integration passes to avoid attention dilution and contradictory ﬁndings
Skills in:
•Using a second independent Claude instance to review generated code without the generator's
reasoning context
•Splitting large multi-ﬁle reviews into focused per-ﬁle passes for local issues plus separate
integration passes for cross-ﬁle data ﬂow analysis
•Running veriﬁcation passes where the model self-reports conﬁdence alongside each ﬁnding to
enable calibrated review routing
Domain 5: Context Management & Reliability
Task Statement 5.1: Manage conversation context to preserve critical information
across long interactions
Knowledge of:
•Progressive summarization risks: condensing numerical values, percentages, dates, and customer-
stated expectations into vague summaries
Claude Certification ProgramExam guide
•The "lost in the middle" effect: models reliably process information at the beginning and end of long
inputs but may omit ﬁndings from middle sections
•How tool results accumulate in context and consume tokens disproportionately to their relevance
(e.g., 40+ ﬁelds per order lookup when only 5 are relevant)
•The importance of passing complete conversation history in subsequent API requests to maintain
conversational coherence
Skills in:
•Extracting transactional facts (amounts, dates, order numbers, statuses) into a persistent "case
facts" block included in each prompt, outside summarized history
•Extracting and persisting structured issue data (order IDs, amounts, statuses) into a separate
context layer for multi-issue sessions
•Trimming verbose tool outputs to only relevant ﬁelds before they accumulate in context (e.g.,
keeping only return-relevant ﬁelds from order lookups)
•Placing key ﬁndings summaries at the beginning of aggregated inputs and organizing detailed
results with explicit section headers to mitigate position effects
•Requiring subagents to include metadata (dates, source locations, methodological context) in
structured outputs to support accurate downstream synthesis
•Modifying upstream agents to return structured data (key facts, citations, relevance scores)
instead of verbose content and reasoning chains when downstream agents have limited context
budgets
Task Statement 5.2: Design effective escalation and ambiguity resolution patterns
Knowledge of:
•Appropriate escalation triggers: customer requests for a human, policy exceptions/gaps (not just
complex cases), and inability to make meaningful progress
•The distinction between escalating immediately when a customer explicitly demands it versus
offering to resolve when the issue is straightforward
•Why sentiment-based escalation and self-reported conﬁdence scores are unreliable proxies for
actual case complexity
•How multiple customer matches require clariﬁcation (requesting additional identiﬁers) rather than
heuristic selection
Skills in:
•Adding explicit escalation criteria with few-shot examples to the system prompt demonstrating
when to escalate versus resolve autonomously
Claude Certification ProgramExam guide
•Honoring explicit customer requests for human agents immediately without ﬁrst attempting
investigation
•Acknowledging frustration while offering resolution when the issue is within the agent's capability,
escalating only if the customer reiterates their preference
•Escalating when policy is ambiguous or silent on the customer's speciﬁc request (e.g., competitor
price matching when policy only addresses own-site adjustments)
•Instructing the agent to ask for additional identiﬁers when tool results return multiple matches,
rather than selecting based on heuristics
Task Statement 5.3: Implement error propagation strategies across multi-agent systems
Knowledge of:
•Structured error context (failure type, attempted query, partial results, alternative approaches) as
enabling intelligent coordinator recovery decisions
•The distinction between access failures (timeouts needing retry decisions) and valid empty results
(successful queries with no matches)
•Why generic error statuses ("search unavailable") hide valuable context from the coordinator
•Why silently suppressing errors (returning empty results as success) or terminating entire
workﬂows on single failures are both anti-patterns
Skills in:
•Returning structured error context including failure type, what was attempted, partial results, and
potential alternatives to enable coordinator recovery
•Distinguishing access failures from valid empty results in error reporting so the coordinator can
make appropriate decisions
•Having subagents implement local recovery for transient failures and only propagate errors they
cannot resolve, including what was attempted and partial results
•Structuring synthesis output with coverage annotations indicating which ﬁndings are well-
supported versus which topic areas have gaps due to unavailable sources
Task Statement 5.4: Manage context effectively in large codebase exploration
Knowledge of:
•Context degradation in extended sessions: models start giving inconsistent answers and
referencing "typical patterns" rather than speciﬁc classes discovered earlier
•The role of scratchpad ﬁles for persisting key ﬁndings across context boundaries
Claude Certification ProgramExam guide
•Subagent delegation for isolating verbose exploration output while the main agent coordinates high-
level understanding
•Structured state persistence for crash recovery: each agent exports state to a known location, and
the coordinator loads a manifest on resume
Skills in:
•Spawning subagents to investigate speciﬁc questions (e.g., "ﬁnd all test ﬁles," "trace refund ﬂow
dependencies") while the main agent preserves high-level coordination
•Having agents maintain scratchpad ﬁles recording key ﬁndings, referencing them for subsequent
questions to counteract context degradation
•Summarizing key ﬁndings from one exploration phase before spawning sub-agents for the next
phase, injecting summaries into initial context
•Designing crash recovery using structured agent state exports (manifests) that the coordinator
loads on resume and injects into agent prompts
•Using /compact to reduce context usage during extended exploration sessions when context ﬁlls
with verbose discovery output
Task Statement 5.5: Design human review workﬂows and conﬁdence calibration
Knowledge of:
•The risk that aggregate accuracy metrics (e.g., 97% overall) may mask poor performance on speciﬁc
document types or ﬁelds
•Stratiﬁed random sampling for measuring error rates in high-conﬁdence extractions and detecting
novel error patterns
•Field-level conﬁdence scores calibrated using labeled validation sets for routing review attention
•The importance of validating accuracy by document type and ﬁeld segment before automating high-
conﬁdence extractions
Skills in:
•Implementing stratiﬁed random sampling of high-conﬁdence extractions for ongoing error rate
measurement and novel pattern detection
•Analyzing accuracy by document type and ﬁeld to verify consistent performance across all
segments before reducing human review
•Having models output ﬁeld-level conﬁdence scores, then calibrating review thresholds using
labeled validation sets
•Routing extractions with low model conﬁdence or ambiguous/contradictory source documents to
human review, prioritizing limited reviewer capacity
Claude Certification ProgramExam guide
Task Statement 5.6: Preserve information provenance and handle uncertainty in multi-
source synthesis
Knowledge of:
•How source attribution is lost during summarization steps when ﬁndings are compressed without
preserving claim-source mappings
•The importance of structured claim-source mappings that the synthesis agent must preserve and
merge when combining ﬁndings
•How to handle conﬂicting statistics from credible sources: annotating conﬂicts with source
attribution rather than arbitrarily selecting one value
•Temporal data: requiring publication/collection dates in structured outputs to prevent temporal
differences from being misinterpreted as contradictions
Skills in:
•Requiring subagents to output structured claim-source mappings (source URLs, document names,
relevant excerpts) that downstream agents preserve through synthesis
•Structuring reports with explicit sections distinguishing well-established ﬁndings from contested
ones, preserving original source characterizations and methodological context
•Completing document analysis with conﬂicting values included and explicitly annotated, letting the
coordinator decide how to reconcile before passing to synthesis
•Requiring subagents to include publication or data collection dates in structured outputs to enable
correct temporal interpretation
•Rendering different content types appropriately in synthesis outputs—ﬁnancial data as tables,
news as prose, technical ﬁndings as structured lists—rather than converting everything to a
uniform format
7. How to Prepare
To prepare for this certiﬁcation exam:
•Build an agent with the Claude Agent SDK: implement a complete agentic loop with tool calling, error
handling, and session management. Practice spawning subagents and passing context between
them.
•Conﬁgure Claude Code for a real project: set up CLAUDE.md with a conﬁguration hierarchy, create
path-speciﬁc rules in .claude/rules/, build custom skills with frontmatter options (context: fork,
allowed-tools), and integrate at least one MCP server.
Claude Certification ProgramExam guide
•Design and test MCP tools: write tool descriptions that clearly differentiate similar tools. Implement
structured error responses with error categories and retryable ﬂags. Test tool selection reliability
with ambiguous requests.
•Build a structured data extraction pipeline: use tool_use with JSON schemas, implement validation-
retry loops, design schemas with optional/nullable ﬁelds, and practice batch processing with the
Message Batches API.
•Practice prompt engineering techniques: write few-shot examples for ambiguous scenarios. Deﬁne
explicit review criteria to reduce false positives. Design multi-pass review architectures for large
code reviews.
•Study context management patterns: practice extracting structured facts from verbose tool
outputs, implementing scratchpad ﬁles for long sessions, and designing subagent delegation to
manage context limits.
•Review escalation and human-in-the-loop patterns: understand when to escalate (policy gaps,
customer requests, inability to progress) versus resolve autonomously. Practice designing human
review workﬂows with conﬁdence-based routing.
8. Preparation Exercises
Complete these hands-on exercises to build practical familiarity with the topics covered on the exam.
Each exercise is designed to reinforce knowledge across one or more exam domains.
Exercise 1: Build a Multi-Tool Agent with Escalation Logic
Objective: Practice designing an agentic loop with tool integration, structured error handling, and
escalation patterns.
Steps:
•Deﬁne 3-4 MCP tools with detailed descriptions that clearly differentiate each tool's purpose,
expected inputs, and boundary conditions. Include at least two tools with similar functionality that
require careful description to avoid selection confusion.
•Implement an agentic loop that checks stop_reason to determine whether to continue tool
execution or present the ﬁnal response. Handle both "tool_use" and "end_turn" stop reasons
correctly.
•Add structured error responses to your tools: include errorCategory
(transient/validation/permission), isRetryable boolean, and human-readable descriptions. Test that
the agent handles each error type appropriately (retrying transient errors, explaining business
errors to the user).
Claude Certification ProgramExam guide
•Implement a programmatic hook that intercepts tool calls to enforce a business rule (e.g., blocking
operations above a threshold amount), redirecting to an escalation workﬂow when triggered.
•Test with multi-concern messages (e.g., requests involving multiple issues) and verify the agent
decomposes the request, handles each concern, and synthesizes a uniﬁed response.
Domains reinforced: Domain 1 (Agentic Architecture & Orchestration), Domain 2 (Tool Design & MCP
Integration), Domain 5 (Context Management & Reliability)
Exercise 2: Conﬁgure Claude Code for a Team Development Workﬂow
Objective: Practice conﬁguring CLAUDE.md hierarchies, custom slash commands, path-speciﬁc rules,
and MCP server integration for a multi-developer project.
Steps:
•Create a project-level CLAUDE.md with universal coding standards and testing conventions. Verify
that instructions placed at the project level are consistently applied across all team members.
•Create .claude/rules/ ﬁles with YAML frontmatter glob patterns for different code areas (e.g., paths:
["src/api/**/*"] for API conventions, paths: ["**/*.test.*"] for testing conventions). Test that rules
load only when editing matching ﬁles.
•Create a project-scoped skill in .claude/skills/ with context: fork and allowed-tools restrictions.
Verify the skill runs in isolation without polluting the main conversation context.
•Conﬁgure an MCP server in .mcp.json with environment variable expansion for credentials. Add a
personal experimental MCP server in ~/.claude.json and verify both are available simultaneously.
•Test plan mode versus direct execution on tasks of varying complexity: a single-ﬁle bug ﬁx, a multi-
ﬁle library migration, and a new feature with multiple valid implementation approaches. Observe
when plan mode provides value.
Domains reinforced: Domain 3 (Claude C...