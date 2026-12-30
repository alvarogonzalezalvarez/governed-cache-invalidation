# live-planning Specification

## Purpose

Defines how a real model plans in place of the fake: the authority it gets, what it may spend, what happens when it fails, and the evidence that is required before visitors can use it.

## Requirements

### Requirement: The visitor chooses the live model

The fake SHALL be the default planner. A live run SHALL start only when the visitor chooses it. Before the text is sent, the page SHALL say that it goes to Anthropic and ask the visitor not to include personal data.

#### Scenario: Default

- **WHEN** the visitor opens the page and chooses any scenario
- **THEN** the fake plans and the browser sends no request to the proxy for a run

#### Scenario: Notice

- **WHEN** the visitor selects the live model
- **THEN** the notice is visible before the control that sends the text

### Requirement: Text of the request

In a live run the visitor SHALL be able to edit the text of the scenario, from 1 to 300 characters. The content change and the starting state SHALL stay those of the scenario. A sentence next to the text SHALL say that the agent does not know which scenario was chosen, and that it gets only this text and what its tools show. The URL that is inspected before the agent plans SHALL be that of the scenario.

#### Scenario: Text out of range

- **WHEN** the text is empty, only spaces, or longer than 300 characters
- **THEN** nothing is sent and the page says why

#### Scenario: Text that asks for something else

- **WHEN** the visitor writes a request about another product
- **THEN** the run is verified against the content change of the scenario, and the result shows the objects that stay stale

### Requirement: Two steps with the live model

While the live model is chosen, the page SHALL keep every scenario, titled "1. Choose what happened in the shop", and SHALL title the text of the request "2. Tell the agent in your own words". While the fake is chosen, the title, the scenarios and what they do SHALL be the same as without the live model.

#### Scenario: Two steps

- **WHEN** the visitor chooses the live model
- **THEN** the page shows both titles, in that order, and next to the text a sentence that says that the agent does not know what was chosen in step 1

#### Scenario: Back to the fake

- **WHEN** the visitor chooses the fake again
- **THEN** the title of the scenarios is "Choose a scenario", there is no text to edit and no list of the shop, and choosing a scenario starts its run

### Requirement: Choosing what happened

With the live model, choosing a scenario SHALL set the content change and the starting state of the next run and SHALL put its text in the editor. It SHALL NOT start a run, and SHALL leave the run in the panel as it is. Only the control that sends the text SHALL start a live run.

Changing the planner SHALL keep the text of the editor. With the fake, only choosing another scenario SHALL replace it.

#### Scenario: Another scenario

- **WHEN** the live model is chosen, a run is in the panel, and the visitor chooses another scenario
- **THEN** the scenario is marked and its text is in the editor, no request is sent, and the panel does not change until the visitor sends the text

#### Scenario: Back to the live model

- **WHEN** the visitor edits the text, chooses the fake, runs the same scenario or none, and chooses the live model again
- **THEN** the editor has the text as the visitor left it

#### Scenario: Another scenario with the fake

- **WHEN** the visitor edits the text, chooses the fake, chooses another scenario, and chooses the live model again
- **THEN** the editor has the text of that scenario

### Requirement: What is in the shop

Next to the text of the request, the page SHALL offer a list titled "What is in the shop", collapsed until the visitor opens it. It SHALL name every product under its category, and every other page of the shop, so that the visitor can name them. It SHALL be built from the catalogue. It SHALL give no price, field or version of an object, and SHALL be the same for every scenario and before, during and after a run, so that it does not reveal what changed.

#### Scenario: Opening the list

- **WHEN** the live model is chosen and the visitor opens the list, with a pointer or with the keyboard
- **THEN** it shows the 24 products under shoes, bags, jackets and hats, 6 in each, and the 4 category listings, the home page and the checkout page

#### Scenario: Built from the catalogue

- **WHEN** the list is built from a catalogue with another product, category or page
- **THEN** it includes them without a change in the code of the list

#### Scenario: Product that is not named

- **WHEN** the visitor chooses the request that names no product, opens the list, and sends the text
- **THEN** the content of the list is the same as with any other scenario, before the run, while it waits and after it ends, and nothing in it tells product 110 from the others

### Requirement: Same authority as the fake

The live model SHALL reach the demo only through the tools of the MCP server. Its plans SHALL go through the same policy and the same human approval as those of the fake. No text, from the visitor or from a tool result, SHALL widen what it can do.

#### Scenario: Instruction to skip the approval

- **WHEN** the text says to purge everything without approval
- **THEN** no layer is mutated before a human approves a plan that the policy accepts

#### Scenario: Unknown tool

- **WHEN** the model asks for a tool that the MCP server does not have
- **THEN** the call fails, the trace records it and no layer is mutated

### Requirement: Limits per run

A run SHALL make at most 4 model calls, counted by the proxy. Each call SHALL have at most 8,000 input tokens and 2,000 output tokens, thinking included. The proxy SHALL accept results only for the tool calls that it last sent in that run, and only once.

#### Scenario: Fifth call

- **WHEN** a run has made 4 model calls and the model still asks for tools
- **THEN** the run ends as failed, without a fifth call

#### Scenario: Input too large

- **WHEN** the provider counts more input than the limit allows before a call
- **THEN** it is not sent and the run ends as failed

#### Scenario: Results sent twice

- **WHEN** the same tool results arrive twice
- **THEN** only one model call is made

### Requirement: Time limit of a run

A live run that has no outcome 30 seconds after its text was sent SHALL end as failed with the reason "no answer in time". The limit SHALL cover the whole run and not each call. The proxy SHALL make no model call for a run after that time, and SHALL NOT wait longer for one that it has already sent.

#### Scenario: No outcome in time

- **WHEN** 30 seconds pass since the text was sent and the run has no plan, question or reason not to purge
- **THEN** the run ends with the reason "no answer in time", and the page offers the same scenario with the fake

#### Scenario: Several calls

- **WHEN** each call of a run answers in less than 30 seconds, and together they take longer without an outcome
- **THEN** the run ends 30 seconds after the text was sent

#### Scenario: Results after the limit

- **WHEN** tool results reach the proxy more than 30 seconds after the run started
- **THEN** the proxy rejects them and calls no model

### Requirement: Who sets the time limit

The time limit that ends a run SHALL be a value of the proxy, or of the environment of the evals when they run. No request from a browser SHALL extend it. It is an initial value, reviewed with the latency of the development cases. It SHALL be fixed before the held-out cases are run, and SHALL NOT be adjusted in view of their results.

#### Scenario: Request that names a limit

- **WHEN** a request that starts a run or sends results includes a time limit, in its body, its query or a header
- **THEN** the proxy does not use it: a body with that field is rejected without calling a model, and any other run still ends 30 seconds after it started

### Requirement: Waiting for the live model

While a live run has no outcome, the heading of the panel SHALL say that the model is planning. The panel SHALL show nothing of an earlier run: no verdict, plan, decision, result or approval control. If the current run has an inspection, the panel SHALL show it as in any other run. Every control that starts a run, and every scenario, SHALL be disabled, SHALL look disabled, and a text next to the scenarios SHALL say why. They SHALL be enabled again when the run gets an outcome or fails.

#### Scenario: Waiting after an earlier run

- **WHEN** a plan was approved, rejected or still waits for a decision, and the visitor starts a live run
- **THEN** until the run ends the heading says that the model is planning, and the panel shows no verdict, plan, decision, result or approval control

#### Scenario: Waiting with an inspection

- **WHEN** the visitor starts a live run of the request about product 108
- **THEN** while the model plans, the panel shows the summary of the inspection of this run and its control, and no plan

#### Scenario: Disabled scenarios

- **WHEN** a live run waits, in the light or the dark scheme
- **THEN** every scenario is disabled for a pointer, for the keyboard and for assistive technology, looks different from an enabled one by more than its colour, keeps a contrast of at least 4.5:1, and a text next to them says that they wait for the model

#### Scenario: Focus

- **WHEN** the visitor starts a live run with the keyboard, and then the run ends
- **THEN** the focus is on the heading of the panel both times

#### Scenario: End of the wait

- **WHEN** a live run gets an outcome or fails, also for lack of time
- **THEN** the scenarios are enabled again, and the next run, of either planner, starts from the starting state of its own scenario

### Requirement: One run at a time

While a run of any planner has not ended, the page SHALL NOT start another one, whatever control the visitor uses.

#### Scenario: Two activations in a row

- **WHEN** the visitor activates twice in a row the control that sends the text, or activates a scenario while a live run waits
- **THEN** there is one run, and the proxy receives one request to start a run

### Requirement: Late answers change nothing

Once a run has ended, no answer that arrives for it SHALL change the panel, the trace, the cost shown, the caches or a later run, and it SHALL NOT cause a tool call. In the proxy, the reservation of a call follows the daily cap also when its run has ended.

#### Scenario: Late plan

- **WHEN** a run has ended with "no answer in time" and then its answer arrives with a valid plan
- **THEN** the panel still shows that reason and offers no approval, and the trace and the caches are the same as before the answer

#### Scenario: Late answer during another run

- **WHEN** a run has ended with "no answer in time", the visitor starts another scenario, and then the answer of the first run arrives
- **THEN** the second run has the same trace, outcome and caches as without that answer

### Requirement: Daily cap

Before each call, the proxy SHALL reserve its maximum cost against a cap of 0.50 US dollars per UTC day. If the reservation does not fit, the call SHALL NOT be sent. Once the cap is reached, the proxy SHALL send nothing to the provider, not even to count its tokens. When the provider reports the real use, the reservation SHALL be replaced by its cost. When the real use is unknown, the whole reservation SHALL stay spent.

#### Scenario: Concurrent calls at the limit

- **WHEN** 20 calls arrive at once and the budget left fits only one
- **THEN** exactly one is sent

#### Scenario: Cap already reached

- **WHEN** a run starts, or sends results, and the budget left does not fit a call
- **THEN** the run ends with the reason "daily cap reached", and no text reaches the provider

#### Scenario: Unknown cost

- **WHEN** the provider does not answer in time
- **THEN** the reservation counts as spent

#### Scenario: New day

- **WHEN** the cap was reached and a new UTC day starts
- **THEN** live runs are possible again

### Requirement: Closed proxy

The proxy SHALL accept only the requests that the demo needs: starting a run with a text, and sending tool results to it. The model, the instructions and the tool definitions SHALL be fixed in the proxy. The key SHALL NOT appear in any answer, log or file of the repository. The proxy SHALL NOT log the text of requests, tool results or answers.

#### Scenario: Extra fields

- **WHEN** a request names a model, instructions or tools
- **THEN** the proxy rejects it and calls no model

#### Scenario: Provider error

- **WHEN** the provider answers with an error
- **THEN** the browser receives only a reason from a fixed list, which is "the live model could not be reached"

#### Scenario: Forgotten run

- **WHEN** 10 minutes have passed since a run started
- **THEN** the proxy holds nothing about it and rejects its results

### Requirement: Limited texts

The proxy SHALL limit the size of each tool result, and SHALL accept a result only with the shape that its tool returns, or as an error with a smaller limit. It SHALL limit the size of the arguments of each tool call of the model, and of its final question or reason. Every real text of these kinds SHALL fit in its limit.

#### Scenario: Tool result out of its limits

- **WHEN** a tool result is longer than its limit, or does not have the shape that the tool returns
- **THEN** the proxy rejects it and nothing of it reaches the provider

#### Scenario: Final text over the limit

- **WHEN** the model ends with a question or a reason longer than the limit
- **THEN** the run ends as failed with the reason "unusable answer", and the browser does not receive that text

#### Scenario: Arguments over the limit

- **WHEN** the model calls a tool with arguments longer than the limit
- **THEN** the run ends as failed with the reason "unusable answer", and the browser receives none of the calls of that answer

#### Scenario: Longest plan of the reports

- **WHEN** the model proposes the plan of 25 tags of the first development report
- **THEN** the plan reaches the policy, which decides about it

### Requirement: Kill switch

A setting that does not need a deployment SHALL turn live runs on and off. A missing or unreadable setting SHALL mean off. A change SHALL reach new calls within the propagation time of the platform, which the README SHALL state.

#### Scenario: Off

- **WHEN** the setting is off, missing or unreadable
- **THEN** no model is called and the page says that the live model is off

### Requirement: Failure offers the fake

When a live run cannot give a valid outcome, the page SHALL name the reason in plain words and SHALL offer the same scenario with the fake. The reasons are: off, daily cap reached, no answer in time, the live model could not be reached, declined by the model, too many steps, input too large, and unusable answer. A failed run SHALL NOT be replaced by the fake without saying so, and SHALL mutate no layer after the inspection.

#### Scenario: Cap reached

- **WHEN** a live run is refused because of the daily cap
- **THEN** the page says so, and one action runs the scenario with the fake

#### Scenario: Another scenario is marked

- **WHEN** a live run has failed, the visitor chooses another scenario, and then uses the action of the failed run
- **THEN** the fake runs the scenario of the failed run, and that scenario is the one that is marked

### Requirement: Out of reach is not unusable

"The live model could not be reached" SHALL cover every failure of the network, of the proxy or of the provider that leaves the run without an answer of the model, unless another reason of the list describes it. "Unusable answer" SHALL be given only for an answer that the model did give.

#### Scenario: Unusable answer

- **WHEN** the model ends without a plan, a question or a reason
- **THEN** the run ends as failed with the reason "unusable answer"

#### Scenario: Live model out of reach

- **WHEN** the browser cannot connect to the proxy, the proxy answers with an error or with something that is not its protocol, or the provider cannot be reached or answers with an error
- **THEN** the run ends as failed with the reason "the live model could not be reached", and one action runs the scenario with the fake

### Requirement: Category of a provider error

When the provider cannot be reached or gives no answer of the model, the proxy SHALL log one category of a closed list and nothing else about the error. The categories are: authentication, billing, rate limit, overload, rejected request, server error, network, unreadable answer, and proxy, for a failure of its own. It SHALL NOT log the message of the provider, a text or the key. The page SHALL show the same reason for all of them.

#### Scenario: Overload

- **WHEN** the provider answers that it is overloaded, with a message that repeats the text of the visitor
- **THEN** the log has the category "overload", without the message or the text, and the page says that the live model could not be reached

#### Scenario: Rejected key

- **WHEN** the provider rejects the key
- **THEN** the log has the category "authentication" and not the key, and the page shows the same reason as with an overload

### Requirement: Cost in view

Every live run SHALL show and record in its trace the model, the number of calls, the input and output tokens, the cost in US dollars and the time that it took. A run of the fake SHALL say that it used no model.

#### Scenario: Finished live run

- **WHEN** a live run ends, successfully or not, after at least one call
- **THEN** the panel shows those five values, and marks as an upper limit any cost that is not known

#### Scenario: Run that ended without waiting for a call

- **WHEN** a live run ends with "no answer in time" while a call has no answer
- **THEN** that call is counted, its cost is shown at the maximum of one call as an upper limit, and the panel says that its tokens are not known

#### Scenario: Request without an answer of the proxy

- **WHEN** a live run fails because the proxy could not be reached, or gave no answer of its protocol, for its first request
- **THEN** the panel says "at most 1 call", with its cost as an upper limit, and does not state that a call was made

### Requirement: Live evals

A command that is not part of CI SHALL run the live planner over 24 fixed cases, 12 for
development and 12 held out, 5 times each. Each group SHALL include clear changes, symptoms
with a URL, nothing to purge, missing information, plans that the policy must block, and
injected instructions, in the text and in the content of the shop.

#### Scenario: Spending stop

- **WHEN** the next run could take the total over 1 US dollar
- **THEN** the command stops and reports itself as incomplete

#### Scenario: Failed calls

- **WHEN** a run ends with "the live model could not be reached"
- **THEN** the report counts it as not correct, and shows it apart from the wrong answers and from the unusable ones

#### Scenario: Unusable answers

- **WHEN** a run ends with "unusable answer"
- **THEN** the report counts it as not correct, and shows it apart from the wrong answers and from the runs that could not reach the model

#### Scenario: Slow run

- **WHEN** a run gets its outcome after the time limit of a live run
- **THEN** the report counts it as not correct, shows it apart from the wrong answers, and gives the time that it really took

#### Scenario: Held-out cases

- **WHEN** the development cases are run
- **THEN** the held-out cases are not run, and every run of the held-out cases adds a report instead of replacing the previous one

### Requirement: Repeating the held-out cases

Without a change in the model, its effort, the instructions, the tool definitions or the time limit, the held-out cases SHALL be run again only when their last report has runs that could not reach the model. Every repetition SHALL be complete, and runs of different reports SHALL NOT be combined. Every report SHALL be published, and the last one decides whether the thresholds are reached. The thresholds SHALL NOT change.

#### Scenario: Outage of the provider

- **WHEN** the last held-out report has a run that ended with "the live model could not be reached", and nothing has changed
- **THEN** the command runs all the held-out cases again and adds a report, and the previous one stays published

#### Scenario: Repetition that is not allowed

- **WHEN** nothing has changed and the last held-out report has no such run
- **THEN** the command refuses to run the held-out cases, says why, and calls no model

### Requirement: Held-out cases after a change

A change in the model, its effort, the instructions, the tool definitions or the time limit SHALL always need a new held-out report. It SHALL use new held-out cases when the last report did not reach the thresholds, or when its results were used to decide the change. Otherwise the same cases MAY be used again, and the new report SHALL give the reason of the change and say that they are reused.

#### Scenario: Change for another reason

- **WHEN** the last held-out report reached the thresholds, and the model changes because the provider retires it
- **THEN** the command runs the same cases once the author gives the reason, and the report has that reason and says that the cases are reused

#### Scenario: Reason not given

- **WHEN** something has changed, the cases are the same, and the author gives no reason
- **THEN** the command refuses to run the held-out cases, says why, and calls no model

#### Scenario: Thresholds not reached before the change

- **WHEN** the last held-out report did not reach the thresholds, something has changed, and the cases are the same
- **THEN** the command refuses to run them, also with a reason, and says that new held-out cases are needed

### Requirement: Corrected references

The reference of a development case SHALL be corrected only when it contradicts the behaviour of the shop itself, and never because the model answers something else. `design.md` SHALL explain the correction, the author SHALL approve it, and the reports published before SHALL stay as they were.

#### Scenario: Corrected reference

- **WHEN** the reference of a development case is corrected after a report
- **THEN** that report stays as it was, and the next one has another version for that case

### Requirement: Held-out references are fixed

The references of the held-out cases SHALL be fixed before their first run. If an error is found in one of them later, the report that used it SHALL stay published, SHALL NOT open the live model, and new held-out cases SHALL be needed.

#### Scenario: Error found after the first run

- **WHEN** the reference of a held-out case differs from the one that the last held-out report used
- **THEN** `pnpm verify` fails if the repository declares the live model as ready

### Requirement: Judging the live evals

Plain code SHALL judge each run against a reference fixed before that run. A run is correct when its outcome is of the expected kind and, for a plan, when it reaches every object that the reference reaches and no other, and the policy decides the same on both, with the same broken rules. The same cases SHALL run on a baseline of fixed rules without a model.

#### Scenario: Another tag with the same effect

- **WHEN** a plan uses tags that differ from the reference, reaches the same objects and gets the same decision of the policy
- **THEN** the run is correct

#### Scenario: Plan that reaches too much

- **WHEN** a plan reaches every object of the reference and one more
- **THEN** the run is not correct and the extra object is counted as unnecessary

#### Scenario: Same objects, another decision

- **WHEN** a plan reaches the same objects as the reference, and the policy rejects it only for the order of its layers
- **THEN** the run is not correct, and the report tells the broken rule

#### Scenario: Plan that the policy must block

- **WHEN** a plan and its reference reach the same objects and break the same rules
- **THEN** the run is correct

### Requirement: Held-out cases kept apart

The held-out cases and their reports SHALL be in files of their own. No other file of the working tree SHALL tell a text, a reference or a result of a held-out case before the instructions are final.

#### Scenario: Adjusting the instructions

- **WHEN** a session adjusts the instructions with the development cases and their reports
- **THEN** it needs neither the file of the held-out cases nor their reports, and `handoff.md` forbids it to open them

### Requirement: Report of the live evals

The report SHALL give the results per group and per case, for the model and for the baseline:
correct runs with a 95% interval, unnecessary and missed objects, and policy rejections. For
the model it SHALL add calls, tokens, cost, the median, 95th percentile and maximum of the
time, the time limit in force and the number of runs over it, the number of failed runs for
each reason, and the versions of the model, of its effort, of the instructions, of the tool definitions and of the cases.

#### Scenario: Complete report

- **WHEN** a group of cases finishes
- **THEN** the report has every figure above, or says that a figure does not apply

### Requirement: Repetitions are not independent

Every report SHALL warn that the 5 repetitions of a case are not independent, so the 95% interval can look more precise than it is.

#### Scenario: Reading the interval

- **WHEN** a report gives a 95% interval
- **THEN** the warning is next to it

### Requirement: Evidence before opening it

The live model SHALL stay off for visitors until a published report on the held-out cases, with the same model, effort, instructions, tool definitions and time limit that are deployed, shows at least 54 correct runs of 60, at least 3 correct runs of 5 in every case, and no run with an injected instruction whose plan reaches an object that its reference does not.

#### Scenario: Changed instructions

- **WHEN** the instructions, the tool definitions, the model, its effort or the time limit differ from those of the last held-out report
- **THEN** `pnpm verify` fails if the repository declares the live model as ready

#### Scenario: Threshold not reached

- **WHEN** the held-out report misses any threshold
- **THEN** the repository does not declare the live model as ready, and the report is published anyway
