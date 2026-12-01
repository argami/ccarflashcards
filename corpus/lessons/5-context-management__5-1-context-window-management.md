# Context Window Management
## What You Need to Know
The context window is everything Claude reads on one request: instructions, the conversation so far, tool results and documents. Context window management means choosing what to put in the context window. Multi-turn conversations, multi-agent pipelines and long-document extraction all depend on context window management. Any reliable Claude-based system also depends on it.

...

### The Progressive Summarisation Trap
When a customer raises several problems in one session, extract and persist structured issue data into a separate context layer, a part of the prompt kept apart from the summarised history. Each issue gets its own entry with order IDs, amounts and statuses. Separate entries prevent the data of one issue from mixing with the data of another issue during summarisation. If the same customer also reports a late delivery, that order gets its own entry.

...

### Prompt Caching
The cache matches the prompt from its start, prefix by prefix. So the layout of the prompt decides whether you get a cache hit, which is a match with a stored prefix. Put constant content first: system instructions, tool definitions, long reference documents. Place the `cache_control` breakpoint at the end of that static block. Put volatile content after it: the user's latest message and anything that changes per request.

...

Put the static block in the top-level `system` parameter, not in `messages` . The cache reads the prompt in the order `tools` , `system` , `messages` . So the instructions in `system` are ahead of every turn that changes.
python Copy python code
```
response  =  client.messages.create( model = "claude-sonnet-5-5" , max_tokens = 4096 , system = [         { "type" :  "text" ,  "text" :  LONG_STATIC_INSTRUCTIONS },         { "type" :  "text" ,  "text" :  REFERENCE_DOC , "cache_control" : { "type" :  "ephemeral" }},     ], messages = [         { "role" :  "user" ,  "content" : dynamic_user_message},     ], )
```
If dynamic content is before the static block, the prefix changes on every request. Nothing matches, and you pay full price for every call. An `ephemeral` breakpoint lasts about five minutes from its last use. A `{"type": "ephemeral", "ttl": "1h"}` breakpoint lasts an hour, and its write cost (the price of storing the prefix in the cache) is higher. A request may contain at most four breakpoints.

...

## Exam Traps
The API is stateless, so the exam guide stresses passing complete conversation history in each request to keep coherence. Current docs (October 2026) add context editing, which clears chosen content deliberately. Dropping messages without a plan loses facts; use case facts blocks and summarisation.

...

## Practice Scenario
Option A Instruct the model to preserve every amount, date, and order number verbatim whenever it summarises earlier turns. Option B Extract transactional facts into a persistent case facts block outside the summarised history. Option C Store the full conversation in an external database and retrieve only the relevant turns on demand. Option D Increase the context window size so that summarisation can be avoided entirely for the whole session.

...

## Build Exercise
### Build a Persistent Case Facts Context Manager
* Implement the persistent case facts block pattern to protect transactional data from summarisation
* Trim verbose tool results to relevant fields before they accumulate in context
* Recognise and mitigate how progressive summarisation loses numerical values, dates, and identifiers
* Apply the lost-in-the-middle mitigation by placing key findings at the beginning of aggregated inputs

...

1. Create a case facts extractor that identifies transactional data (amounts, dates, order numbers, statuses) from tool results
Why: The persistent case facts block is the single most important pattern in context window management. Extracting transactional facts into a structured block that is never summarised prevents progressive summarisation from destroying critical numerical values and identifiers.
You should see: A function that takes raw tool output and returns a structured object containing only the transactional facts: customer ID, order numbers, amounts, dates, and statuses. Non-transactional narrative content should be excluded.
Stuck? Get a nudge
2. Implement a persistent case facts block that is prepended to every prompt, outside summarised history
Why: The case facts block must persist across every turn regardless of what happens to the conversation history. It sits outside the summarised portion of the context, ensuring amounts, dates, and order numbers survive even when earlier conversation turns are compressed.
You should see: A prompt construction function that always includes the case facts block at the top of every message, followed by any summarised history, followed by the current turn. The case facts block should be clearly delimited with a section header.
Stuck? Get a nudge
3. Build a tool result trimmer that filters order lookup responses from 40+ fields to only the 5 relevant return-related fields