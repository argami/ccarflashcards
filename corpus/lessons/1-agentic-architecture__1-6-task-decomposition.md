[Skip to content](https://aicertguides.com/learn/1-agentic-architecture/1-6-task-decomposition#main-content)

Expand sidebarCollapse sidebar

Domain 1Task 1.6

[Sign in to track progress](https://aicertguides.com/login?next=%2Flearn%2F1-agentic-architecture%2F1-6-task-decomposition)

# Task Decomposition Strategies

Learn this interactivelyConcept Check\|Build Coach

## What You Need to Know

Task decomposition splits complex work into pieces an agentic system can handle. A fixed sequential pipeline, also called prompt chaining, runs predetermined steps in order. Dynamic adaptive decomposition generates subtasks from what each step discovers. The wrong pattern makes the results worse in predictable ways. Attention dilution is a failure mode that occurs when the work is split into too few passes.

This lesson uses one made-up example throughout: the development team at an online bookshop. The team's agent has two jobs. It reviews each pull request before the team merges it. Its other job is to add tests to the shop's legacy checkout code. Legacy code is old code that the team still runs, and this code has almost no tests.

### Fixed Sequential Pipelines (Prompt Chaining)

In a fixed pipeline, each step takes the previous step's output as input. The sequence does not change based on intermediate results.

Prompt chaining can split the bookshop's code review into three sequential steps.

1. A local analysis pass on each file individually (style, bugs, complexity).
2. After all local passes, a cross-file integration pass (data flow, API consistency, import chains).
3. A step that compiles the results into one review report.

Fixed pipelines suit predictable, structured tasks with known steps: code reviews, document processing, data extraction pipelines and compliance checks. The same input always follows the same path. That gives three advantages.

- Consistent, reliable results.
- Easy debugging, because you know which step produced which output.
- Easy monitoring, because you can log the output of each step.

A fixed pipeline cannot adapt to unexpected findings. If Step 2 finds that half the changed files call a function the pull request deletes, Step 3 still only compiles the report. It cannot add a step to check the callers of the deleted function.

Key Concept

Prompt chaining suits predictable, structured tasks. It is consistent and reliable and cannot adapt to unexpected findings.

### Dynamic Adaptive Decomposition

With dynamic decomposition, the plan changes as the agent learns. The agent starts with a high-level goal. It investigates, and it plans from what it finds. New information may change the remaining steps, and the agent adapts the plan.

The checkout tests need this pattern. Nobody knows at the start which parts of the legacy code depend on which, so nobody can write the steps in advance. The agent works like this.

1. Map the checkout code's structure (directories, modules, dependencies).
2. Identify high-impact areas (most-used modules, modules with the most bugs, untested critical paths).
3. Write a prioritised test plan from the map.
4. Start writing tests, and discover that the basket module depends on the discount module, which has no tests.
5. Reprioritise: test the discount module first so the basket tests can rely on it.
6. Keep adapting as new dependencies and issues emerge.

This pattern suits open-ended investigation where the full scope is unknown at the start: exploring legacy systems, security audits, research projects and debugging unfamiliar codebases. It responds to unexpected complexity. It gives more thorough results on open-ended tasks, because it does not force the task into a predetermined plan. It is less predictable. Execution time varies with discoveries, so completion time and resource usage are harder to estimate. Debugging is also harder.

### Choosing a Pattern

Match the pattern to the task's characteristics. The bookshop's code review has known steps and needs a fixed pipeline. The checkout tests have unknown scope and need dynamic decomposition.

| Task Characteristics | Pattern | Reasoning |
| --- | --- | --- |
| Steps known in advance, structured input | Fixed pipeline | Consistency and reliability outweigh adaptability |
| Open-ended, unknown scope | Dynamic decomposition | Adaptability is essential when the problem is not fully defined |
| Multi-file code review | Fixed pipeline | Per-file analysis + cross-file integration is predictable |
| Legacy codebase exploration | Dynamic decomposition | Dependencies and issues emerge during investigation |
| Document extraction | Fixed pipeline | Fields and format are predetermined |
| Debugging an unfamiliar system | Dynamic decomposition | Root cause is unknown; investigation must adapt |

### The Attention Dilution Problem

Attention dilution occurs when an agent processes too many items in a single pass. The depth of analysis becomes inconsistent: some items get thorough analysis, and the agent misses obvious issues in other items. The model allocates attention across all the items in its context, so each item gets less attention as the count grows. Early items get a disproportionate share, and the model skims later items. Three symptoms appear.

- Detailed feedback on the first few items, and increasingly shallow analysis on later ones.
- A pattern flagged as a problem in one item while identical content is approved in another.
- Obvious bugs or errors missed in some items while minor style issues are caught in others.

Suppose the agent reviews a 30-file pull request in one pass. It flags file 3 for not checking whether a customer is signed in. File 24 has the same missing check, but it passes. The agent does not notice a wrong tax calculation in file 27.

### The Fix: Multi-Pass Architecture

The fix is structural. A better model, a larger context window or a more detailed prompt still leaves every item in one pass. Multi-pass architecture splits the work into two layers. In the per-item layer, each file, document or module gets its own local analysis pass. That pass gives that item all of the model's attention. After all local passes, a cross-item integration pass looks for cross-cutting concerns: data flow issues, inconsistent pattern usage and cross-file dependencies.

The per-item passes catch local issues consistently, because each item gets dedicated attention. The integration pass catches cross-item issues, because it focuses on the relationships between items instead of doing everything at once.

With 30 single-file passes and one integration pass, the pass for file 27 catches the wrong tax calculation. The integration pass finds that the same missing sign-in check was judged in two different ways.

### In the exam

Exam Trap

A question may offer a fixed pipeline for an open-ended investigation task, or dynamic decomposition for a structured processing task. Match the pattern to the task characteristics, not to what sounds more sophisticated.

A version of the exam's sample question: a code review agent processes 14 files in a single pass.

- Files 1-5: detailed feedback with specific line references, bug identification and improvement suggestions.
- Files 6-9: moderate feedback with some issues identified but less thorough analysis.
- Files 10-14: superficial feedback that misses obvious null pointer bugs and SQL injection vulnerabilities.
- A `forEach` loop flagged as inefficient in File 3, while identical code in File 11 receives no comment.

Large code reviews are split into per-file local analysis passes plus a separate cross-file integration pass to avoid attention dilution. Here the right fix is 14 per-file passes and one integration pass. The integration pass checks data flow and pattern consistency across all files. The per-file passes catch the null pointer bugs in Files 10-14, because each file gets its own pass. The integration pass identifies the inconsistent `forEach` evaluation, because it checks cross-file pattern consistency.

## Exam Traps

Exam Trap

Suggesting a more powerful model, a larger context window or a more detailed prompt as the fix for attention dilution

Attention dilution comes from too many items in one pass. A better model, a larger context window or a more detailed prompt still leaves every item in one pass. Give each item its own local pass, then run a cross-item integration pass.

Exam Trap

Choosing dynamic adaptive decomposition for a structured task whose steps are known in advance

An adaptive plan makes the runtime and output depend on what each step finds, so it is less predictable and harder to debug. When the steps are known in advance, a fixed pipeline gives consistent, reliable results.

Exam Trap

Applying fixed pipelines to open-ended investigation tasks

Open-ended tasks require adaptability. Fixed pipelines cannot respond to unexpected findings. Dynamic adaptive decomposition is the correct pattern when the full scope is unknown at the start.

Exam Trap

Batching files into groups without adding a cross-file integration pass

Batching reduces attention dilution within each batch but misses cross-batch issues. Without a dedicated cross-file integration pass, data flow issues and pattern inconsistencies across batches go undetected.

## Practice Scenario

A code review agent processes 14 files and produces detailed feedback for the first 5 files but misses obvious bugs in files 10-14. It also flags a pattern as problematic in one file while approving identical code in another. What is the root cause and solution?

Option AAdd a stronger system prompt emphasising the importance of reviewing all files equally, repeated at the end of the prompt

Option BSplit the review into per-file local analysis passes plus a separate cross-file integration pass

Option CReduce the number of files reviewed per run to 5 and process in batches

Option DThe model’s context window is too small; upgrade to a model with a larger context window

Check Answer

## Build Exercise

Build Exercise

### Build a Multi-Pass Code Review Pipeline

Difficulty

60 minutes

What you'll learn

- Why attention dilution produces inconsistent analysis depth across files in single-pass reviews
- How multi-pass architecture (per-item + cross-item) solves the structural attention allocation problem
- The difference between fixed sequential pipelines and dynamic adaptive decomposition
- Why batching without a cross-file integration pass still misses cross-cutting issues
- How to identify attention dilution artefacts: same pattern flagged in one file, approved in another

1. Create a code review agent that accepts a directory path containing at least 10 source files
Why: The 10+ file threshold is where attention dilution becomes observable. The exam uses a 14-file example where detailed feedback for early files degrades to superficial analysis for later files. Your setup must replicate this scale.

You should see: A code review function that reads all files in a directory and prepares them for analysis. It should handle at least 10 TypeScript or JavaScript source files.

Stuck? Get a nudge

2. Implement a single-pass review that processes all files at once and record the results
Why: The single-pass approach is the baseline that demonstrates attention dilution. The exam expects you to recognise the symptoms: thorough analysis for early files, shallow analysis for later files, and contradictory pattern evaluation.

You should see: A review result where early files receive detailed feedback with specific line references and bug identification, while later files receive increasingly brief or missing feedback. This is the attention dilution pattern.

Stuck? Get a nudge

3. Implement per-file local analysis passes that produce structured feedback for each file individually (bug count, severity, specific line references)
Why: Per-file passes give each file all of the model’s attention. This is the first layer of multi-pass architecture. The exam contrasts this with single-pass to show that structural decomposition solves attention dilution, not better prompts or larger context windows.

You should see: Consistent analysis depth across all files. The last file receives the same level of detail as the first. Each review includes bug count, severity ratings, and specific line references in a structured format.

Stuck? Get a nudge

4. Implement a cross-file integration pass that checks for data flow issues, API consistency, and pattern usage consistency across all files
Why: Per-file passes catch local issues but miss cross-cutting concerns. The exam tests whether you include a cross-file integration pass — batching without it still misses data flow issues and pattern inconsistencies across files.

You should see: A separate analysis that takes the per-file summaries and checks for cross-file issues: inconsistent API usage, data flow problems between modules, and patterns used differently across files.

Stuck? Get a nudge

5. Compare results: document which issues the single-pass review caught versus the multi-pass approach, paying special attention to consistency of analysis depth across all files
Why: This comparison demonstrates the exam argument quantitatively. Attention dilution is not a model capability problem — it is an architectural problem. The same model produces better results with multi-pass architecture, proving the fix is structural.

You should see: A comparison table showing: more total issues found by multi-pass, consistent issue counts across files (no lower counts for later files), and cross-file issues caught only by the integration pass.

Stuck? Get a nudge

6. Record any cases where the single-pass review flagged a pattern in one file but approved identical code in another — these are attention dilution artefacts
Why: Contradictory pattern evaluation is the clearest symptom of attention dilution. The exam uses the forEach example: flagged as inefficient in File 3, approved without comment in File 11. Documenting these artefacts proves the structural nature of the problem.

You should see: At least one case where the single-pass review treated identical code patterns differently across files. The multi-pass review should treat the same pattern consistently.

Stuck? Get a nudge


## Sources

- [Claude Agent SDK Overview](https://platform.claude.com/docs/en/agent-sdk/overview) — Anthropic
- [Anthropic Prompt Engineering Guide](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/overview) — Anthropic
- [CCAR-F Exam Guide v1.0: Task Statement 1.6](https://everpath-course-content.s3-accelerate.amazonaws.com/instructor%2F6nizmqk8tpzpfjvt6qmmav7rh%2Fpublic%2F1783542750%2FClaude+Certified+Architect+%E2%80%93+Foundations+Exam+Guide.pdf#page=8) — Anthropic

[Drill This Domain](https://aicertguides.com/drill?domain=1) [Build Exercises](https://aicertguides.com/exercises/1-agentic-architecture) [Quick Reference](https://aicertguides.com/quick-reference/domain-1) [Glossary](https://aicertguides.com/glossary/domain-1)

[Sign in to track progress](https://aicertguides.com/login?next=%2Flearn%2F1-agentic-architecture%2F1-6-task-decomposition)

[Previous LessonAgent SDK Hooks](https://aicertguides.com/learn/1-agentic-architecture/1-5-agent-sdk-hooks) [Next LessonSession State and Resumption](https://aicertguides.com/learn/1-agentic-architecture/1-7-session-state-resumption)

Take Mock Exam