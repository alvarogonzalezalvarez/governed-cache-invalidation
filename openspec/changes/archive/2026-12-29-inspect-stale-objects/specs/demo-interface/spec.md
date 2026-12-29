# Spec Delta

## ADDED Requirements

### Requirement: The step of the inspector is conditional

The steps at the top of the page SHALL start with the inspector, which diagnoses if the request names a page. That step SHALL read as a branch and not as one more fixed stage: it SHALL state its condition in words and SHALL have a dashed border, which no other step has.

#### Scenario: Reading the steps

- **WHEN** the page opens at 1280×800 or 390×844
- **THEN** the first step says "Inspector diagnoses, if the request names a page", has a dashed border, and is visible without scrolling, and the other five steps follow in their order without a border

### Requirement: The inspected stale object is explained

When a stale object that the request does not name was inspected, the panel SHALL show the conclusion and the report of that inspection, with its URL. It SHALL say why that object was inspected, telling an object that the refill spread from one that it did not, and SHALL give the number of the other stale objects that remain. When the page that the request names was inspected too, that page SHALL go first.

#### Scenario: Stale object that the refill spread

- **WHEN** the plan for product 103 completes
- **THEN** the conclusion in view is that of `/es/category/shoes` after the purge, the panel says that it was inspected because the refill spread its old copy, and that no other stale object remains, and the report shows tags with `product:103` for Akamai and without it for Redis

#### Scenario: Several stale objects

- **WHEN** a plan for `product:103` completes after the change of the legal footer
- **THEN** the panel says why the shoes listing was inspected, and that 28 other stale objects remain

#### Scenario: Two current reports

- **WHEN** the content of the page of product 103 changes while the plan for product 108 waits, and the plan is approved and completes
- **THEN** the panel shows first the page of product 108, with every copy equal, and then that of product 103, says that this one was inspected because it is still stale, and defines each term once

#### Scenario: Nothing else to explain

- **WHEN** the plan for product 101 or for product 108 completes
- **THEN** the panel shows no inspection of a page that the request does not name

### Requirement: Title of the collapsed report

The title of the collapsed report SHALL say how many cached copies did not equal the fresh answer, and out of how many. It SHALL count only the copies that existed before that inspection, and SHALL NOT mention node numbers.

#### Scenario: Summary in the title

- **WHEN** the plan for product 108 or for product 114 completes
- **THEN** the title of the collapsed report is "Inspection before the purge: 2 of 4 cached copies did not match the shop" for product 108, and gives 3 of 3 for product 114, whose inspection stored the fourth copy

## MODIFIED Requirements

### Requirement: Vocabulary is defined

The page SHALL define tag, blast radius, protected and stale in one sentence each, as
text that does not depend on hovering, and SHALL define each term once. The definitions of
tag and stale SHALL come before the scenarios, together with one sentence that says how many
objects the shop has, and that each is copied in three caches so that the shop answers fast. The page SHALL say what the
objects of the shop are and how many there are of each kind.

#### Scenario: Before the first choice

- **WHEN** the page opens
- **THEN** it defines tag and stale, and breaks the 55 objects down into 24 product
  pages, 24 prices, 4 category listings, the home page, a banner and the checkout page

#### Scenario: Words before the scenarios

- **WHEN** the page opens at 1280×800 or 390×844
- **THEN** the sentence "55 objects, each copied in three caches so that the shop answers fast"
  and the definitions of tag and stale come before the first scenario, and all of them are visible without scrolling, the scenario included

#### Scenario: With a plan

- **WHEN** a plan is shown
- **THEN** the panel defines blast radius with its maximum of 25%, and a plan with a
  protected tag also defines protected

### Requirement: The current inspection goes first

When a run has an inspection after the refill, its conclusion and report SHALL take the place of any made before the plan, titled as the state after the purge. The panel SHALL say that an inspection covers one URL and the verification every object. The earlier report SHALL stay available, collapsed and titled as the state before the purge, with what happened before the run. The panel SHALL define each term once, and SHALL NOT pair the nodes of two reports.

#### Scenario: After approving

- **WHEN** the plan for product 108 is approved and completes
- **THEN** the conclusion in view says that every copy found equals the fresh answer, and no text outside the collapsed report and the trace says that a copy is different or that a purge did not reach a node. The title of the collapsed report is part of it, and is in view while it is collapsed

#### Scenario: Purge that does not cure

- **WHEN** a plan for `product:109` completes in the run about product 108
- **THEN** the heading says that verification found 1 object still stale, and the conclusion in view names the copies that are different

#### Scenario: Looking back

- **WHEN** the visitor opens the collapsed report, with a pointer or with the keyboard
- **THEN** it shows the conclusion and the copies found before the purge, and what happened before the run

#### Scenario: Partial failure

- **WHEN** a layer fails during the execution for product 108
- **THEN** the panel keeps the first inspection, titled as made before planning
