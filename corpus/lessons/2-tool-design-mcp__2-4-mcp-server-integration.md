Domain 2Task 2.4

# MCP Server Integration

Learn this interactively

## What You Need to Know

An MCP (Model Context Protocol) server extends Claude by connecting it to an external system. That system can be a database, an API, a development tool or an issue tracker. The way a team configures its servers decides whether the team shares one consistent toolset or has a confusing mix of different configurations.

This lesson uses one made-up example throughout: an energy supplier. Its developers use Claude Code on the customer account website. All of them need Claude to reach the website's GitHub repository and the billing database. One developer also wants to trial a code search server alone.

### The Scoping Hierarchy

Configuration exists at two levels. Most setup problems start when the two levels are confused.

**Project level: `.mcp.json`.** The file is in the project repository root and is version-controlled. So every team member who clones or pulls the repository gets it. Use it for servers the whole team needs: a Jira integration, GitHub tools, internal API connectors. The energy supplier's GitHub and billing database servers belong in this file. The example file below has the GitHub entry and two other servers.

json

```
{
  "mcpServers": {
    "github": {
      "type": "http",
      "url": "https://api.githubcopilot.com/mcp/"
    },
    "atlassian": {
      "type": "http",
      "url": "https://mcp.atlassian.com/v1/mcp/authv2"
    },
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "${WORKSPACE_ROOT:-.}"]
    }
  }
}
```

The example shows two forms of entry. A remote server declares `"type": "http"` and a `url`. A local server declares a `command` and `args`, and communicates over stdio (standard input and output). An entry with a `url` but no `type` is a configuration error. Claude Code reads it as a stdio server, skips it, and tells you to add the `type`.

Both GitHub and Atlassian provide official remote servers now, so neither server uses an `npx` line in the example. `npx` is a command that downloads a package and runs it.

**User level: `~/.claude.json`.** The file is in the user's home directory and is personal. It is not version-controlled and not shared with teammates. Use it for experimental servers, personal integrations, or servers you are testing before proposing them to the team. The energy supplier's trial search server belongs in this file.

Current state

Exam guide v1.0 describes two configuration levels, project and user, and that is the expected exam answer. Current state (checked 6 October 2026): the [MCP documentation](https://code.claude.com/docs/en/mcp) documents three scopes: `local` (the default), `project` and `user`. You select a scope with `-s` / `--scope`. `~/.claude.json` holds the local and user entries.

All tools from all configured servers, project and user level, are discovered at connection time and available simultaneously. There is no manual activation step. If a server is configured and reachable, its tools appear in the agent's toolkit. The developer who runs the trial sees the tools of all three servers in Claude Code.

Current state

Exam guide v1.0 says tools are discovered at connection time and available simultaneously, and that is the expected exam answer. Current state (checked 29 October 2026): Claude Code uses tool search by default. With tool search, only the tool names and server instructions load at session start. Claude loads a tool's full definition when it needs that tool. Every server's tools are still available, and adding servers uses little of the context window. Current state (checked 14 November 2026): Claude Code cuts a tool description that is longer than its length limit. Claude sees only the text before the cut. So the docs say to put critical details near the start of each description.

### Environment Variable Expansion

`.mcp.json` supports `${VARIABLE_NAME}` syntax for environment variable expansion. This syntax keeps credentials out of version control whilst the server configuration stays shared.

json

```
{
  "env": {
    "GITHUB_TOKEN": "${GITHUB_TOKEN}",
    "DATABASE_URL": "${DATABASE_URL}"
  }
}
```

The file references variable names, not values. Each developer sets their own tokens locally, in a shell profile, a `.env` file or a secrets manager (a tool that stores credentials securely). Each developer at the energy supplier uses their own GitHub token. This means:

- The configuration file is safe to commit to version control
- Each developer authenticates with their own credentials
- Token rotation does not require config file changes
- No secrets leak through repository history

A second form, `${VAR:-default}`, expands to `VAR` when `VAR` is set, and to `default` when `VAR` is not set. Use it for machine-specific paths with a sensible default, like `${WORKSPACE_ROOT:-.}` above. Current state (checked 6 October 2026): an unset variable with no default does not stop the rest of the configuration loading. Claude Code warns and continues, so do not rely on a missing token to cause a visible failure.

### MCP Resources

An MCP resource exposes a content catalogue to an agent upfront. So the agent needs no exploratory tool calls to discover what data exists. This description is the way exam guide v1.0 describes resources and the answer that the exam marks as correct.

Current state (checked 6 October 2026): the MCP specification says resources are application-driven. The server lists them, but the client decides when to attach one to the model's context. So the agent sees a resource only when the host, the application that contains the MCP client, shows it. Claude Code shows resources through `@server:resource` mentions and a resource-listing tool.

What to expose as resources:

- Issue summaries: a list of current Jira issues with titles and statuses
- Documentation hierarchies: a table of contents for your internal docs
- Database schemas: table names, column types, and relationships

The benefit is fewer wasted calls. Without resources, an agent might call `list_tables`, then `describe_table` for every table, to learn what data exists. With a database schema resource, the agent has that information immediately. For the energy supplier, that resource is the billing database schema.

Resources show agents what data is available. Tools let them act on it.

### The Build-vs-Use Decision

A team that integrates with an external system can build a custom MCP server or use a community server. This choice appears constantly, in the exam and in real work.

Use community servers for standard integrations:

- Jira, GitHub, Slack, Linear and Notion all have maintained community MCP servers
- They cover standard use cases, the community tests them, and they receive updates
- Using them saves development time and maintenance burden

Build custom servers only when:

- Your team has specific workflows that community servers cannot handle
- You need custom business logic embedded in the tools that the server provides
- You require integration with proprietary internal systems that have no community server

The energy supplier uses an existing GitHub server and does not build one. Its billing database is internal. So if no community server covers that database, a custom connector for it is worth building.

### Detailed MCP Tool Descriptions

Built-in tools such as Grep have rich, detailed descriptions, so the model has better context about them. When an MCP tool has a sparse description, the agent may prefer the built-in tool even when the MCP tool is more capable.

The fix is a description that explains capabilities and outputs in detail. Instead of:

```
search_codebase: "Searches code"
```

Write:

```
search_codebase: "Performs semantic code search across the
entire repository using AST-aware indexing. Returns matching
functions, classes, and methods with full context including
file path, line numbers, and surrounding code. More accurate
than text-based grep for finding code by intent rather than
exact string match. Use this instead of Grep when searching
for code by what it does rather than what it contains."
```

Semantic code search finds code by its meaning, not by its exact text. AST-aware indexing indexes the parsed structure of the code (its abstract syntax tree), not only the text.

The detailed description gives the model enough context to prefer the MCP tool when it is more capable than the built-in alternative. The energy supplier's trial search server needs the same kind of detailed description, or Claude may keep using Grep.

### In the exam

On build-vs-use questions, the exam consistently favours the pragmatic choice. "Evaluate community servers first" is always correct when a standard integration is involved. "Build custom" is only correct when the scenario explicitly describes team-specific requirements that community servers cannot meet.

Key Concept

Project-level `.mcp.json` is version-controlled and shared. User-level `~/.claude.json` is personal. `${ENV_VAR}` syntax keeps credentials out of version control.

## Exam Traps

Exam Trap

Building a custom MCP server for a standard integration like Jira

Community MCP servers exist for standard integrations and should be evaluated first. Custom builds are only justified for team-specific workflows that community servers cannot handle.

Exam Trap

Putting team-wide MCP server configuration in ~/.claude.json

~/.claude.json is user-level and personal, so it is not version-controlled or shared. Team-wide servers belong in .mcp.json at the project root.

Exam Trap

Pasting a token into .mcp.json because the repository is private

A private repository is not a secret store; every clone and fork carries the token in its history. Use ${GITHUB_TOKEN} syntax so each developer sets tokens locally and secrets stay out of repository history.

Exam Trap

Adding a system prompt rule or removing built-in tools to make the agent use an MCP tool

The model does not always follow prompt rules, and removing built-in tools breaks work they still do. The agent reads tool descriptions when choosing, and it prefers built-in tools to MCP tools with sparse descriptions. Expand the description to explain capabilities and outputs.

## Practice Scenario

A team wants Jira in its Claude Code workflow, exposed as MCP tools and configured once for everyone. A developer proposes building a custom MCP server. What is the correct first step?

## Build Exercise

Build Exercise

### Configure MCP Servers with Scoping and Environment Variables

Difficulty

30 minutes

What you'll learn

- Configure project-level MCP servers in .mcp.json for team-wide sharing
- Use environment variable expansion to keep credentials out of version control
- Distinguish between project-level and user-level MCP configuration scoping
- Expose MCP resources to reduce unnecessary exploratory tool calls
- Write enhanced MCP tool descriptions that compete with built-in tool descriptions

1. Create a .mcp.json file in your project root configuring an official MCP server (e.g. the GitHub remote endpoint)

   Why: Project-level .mcp.json is version-controlled and shared with every team member who clones the repository. The exam tests whether you know that team-wide servers belong here, not in ~/.claude.json. Using community servers for standard integrations is always the correct first choice.

   You should see: A .mcp.json file at the project root containing an mcpServers object with at least one server entry. A remote server needs "type": "http" and a url; a local one needs command and args.
2. Use ${GITHUB_TOKEN} environment variable expansion for authentication credentials

   Why: Committing credentials directly in .mcp.json is a security risk the exam penalises. The ${VARIABLE_NAME} syntax lets the configuration file reference environment variables without containing the actual values, keeping secrets out of repository history.

   You should see: The headers section of your server configuration contains ${GITHUB_TOKEN} (not an actual token value). Running git diff confirms no secrets are staged for commit. Each developer sets their own token locally.
3. Add a personal or experimental MCP server to ~/.claude.json for user-level configuration

   Why: User-level configuration in ~/.claude.json is personal, not version-controlled, and not shared with teammates. The exam tests whether you know the scoping hierarchy: .mcp.json for team servers, ~/.claude.json for personal or experimental servers.

   You should see: A ~/.claude.json file with an mcpServers entry for a personal server (e.g. an experimental integration you are testing). This file is NOT in your project repository and NOT in version control.
4. Expose a content catalogue (e.g. a documentation hierarchy or database schema) as an MCP resource

   Why: MCP resources give agents visibility into available data without requiring exploratory tool calls. Without resources, an agent might call list_tables then describe_table for every table, wasting multiple tool calls. A schema resource makes that information available immediately.

   You should see: An MCP resource definition that exposes structured data (e.g. a list of database tables with column types, or a documentation table of contents) accessible at a URI like db://schema/main. The resource should have a name, description, and mimeType.
5. Enhance the tool descriptions for your configured MCP server to explain capabilities and outputs in detail, preventing the agent from preferring built-in tools

   Why: When an MCP tool has a sparse description, the agent prefers built-in tools like Grep because their descriptions are richer and more detailed. The exam tests whether you know that enhanced MCP descriptions are required to compete with built-in tools for selection priority.

   You should see: Tool descriptions that are 3-5 sentences long, explaining what the tool does, what it returns, when to use it, and how it compares to built-in alternatives. For example, a search_codebase tool description that explicitly states it is more accurate than Grep for semantic searches.

## Sources