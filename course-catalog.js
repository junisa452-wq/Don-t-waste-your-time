'use strict';

(function (root) {
const CATALOG = [
  {
    slug: 'html-css-foundations',
    title: 'HTML & CSS Foundations',
    category: 'web',
    level: 'Beginner',
    estimatedMinutes: 210,
    description: 'Create a responsive, accessible website from the ground up.',
    outcomes: ['Structure pages with semantic HTML', 'Style layouts with CSS', 'Make a page work on small screens'],
    lessons: [
      {
        title: 'Give your page structure',
        summary: 'Build a clear document with meaningful HTML elements.',
        content: [
          ['heading', 'A page has a shape'],
          ['paragraph', 'HTML describes the meaning and structure of content. Elements such as header, main, section, and footer help people and assistive technology understand how a page is organized.'],
          ['code', '<main>\n  <h1>My first website</h1>\n  <p>A little corner of the web.</p>\n</main>'],
          ['paragraph', 'Use one clear page heading, keep heading levels in order, and choose elements for their meaning rather than their appearance.'],
        ],
        exercise: {
          prompt: 'Which element should contain the unique, central content of a page?',
          options: ['<main>', '<aside>', '<footer>'],
          answer: 0,
          explanation: 'The main element identifies the primary content of the document.',
        },
      },
      {
        title: 'Style with CSS',
        summary: 'Use selectors, spacing, color, and readable type.',
        content: [
          ['heading', 'Describe how things look'],
          ['paragraph', 'CSS rules pair a selector with declarations. Start with readable type and enough spacing, then add color to create hierarchy.'],
          ['code', 'h1 {\n  color: #234136;\n  margin-bottom: 0.5rem;\n}'],
          ['paragraph', 'Prefer reusable classes for repeated patterns. Keep contrast strong and do not rely on color alone to communicate meaning.'],
        ],
        exercise: {
          prompt: 'In a CSS rule, what does the selector identify?',
          options: ['The element or elements to style', 'The browser window size', 'The file name'],
          answer: 0,
          explanation: 'A selector matches the elements to which the declarations apply.',
        },
      },
      {
        title: 'Make a layout responsive',
        summary: 'Use flexible sizing and media queries for different screens.',
        content: [
          ['heading', 'Design for the screen in front of you'],
          ['paragraph', 'Responsive layouts adapt to available space. Flexible grids, max-widths, and wrapping usually work better than fixed page widths.'],
          ['code', '.cards {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));\n  gap: 1rem;\n}'],
          ['paragraph', 'Test with a narrow viewport and keyboard navigation. Content should remain readable without horizontal scrolling or hidden controls.'],
        ],
        exercise: {
          prompt: 'Which choice is most likely to prevent a layout from overflowing on a phone?',
          options: ['Use flexible columns that can wrap', 'Set every section to 1200px wide', 'Hide all text below 600px'],
          answer: 0,
          explanation: 'Flexible columns can shrink or wrap to the available viewport.',
        },
      },
    ],
    project: {
      title: 'Your personal portfolio',
      brief: 'Create a small, responsive portfolio page that introduces you and highlights one piece of work.',
      milestones: ['Sketch the page structure', 'Build the semantic HTML', 'Style and test mobile layout'],
    },
  },
  {
    slug: 'javascript-for-beginners',
    title: 'JavaScript for Beginners',
    category: 'programming',
    level: 'Beginner',
    estimatedMinutes: 300,
    description: 'Learn core programming ideas and add useful interactions to a page.',
    outcomes: ['Store and transform values', 'Write conditions and functions', 'Respond to page events'],
    lessons: [
      {
        title: 'Values and variables',
        summary: 'Give useful names to values your program needs.',
        content: [
          ['heading', 'Programs work with values'],
          ['paragraph', 'A variable gives a name to a value. Use const when the binding will not be reassigned and let when it will. Choose names that explain what the value represents.'],
          ['code', 'const learnerName = "Alex";\nlet lessonsCompleted = 0;\nlessonsCompleted += 1;'],
          ['paragraph', 'Strings describe text, numbers describe quantities, and booleans represent true or false.'],
        ],
        exercise: {
          prompt: 'Which declaration is the best fit for a value that will not be reassigned?',
          options: ['const', 'let', 'var for every value'],
          answer: 0,
          explanation: 'const communicates that the variable binding will not be reassigned.',
        },
      },
      {
        title: 'Make decisions',
        summary: 'Choose different actions with conditional logic.',
        content: [
          ['heading', 'A condition selects a path'],
          ['paragraph', 'An if statement runs a block when its condition is true. Add else when another action makes sense.'],
          ['code', 'if (score >= 3) {\n  message = "You passed";\n} else {\n  message = "Try once more";\n}'],
          ['paragraph', 'Use comparisons deliberately and make each branch easy to understand.'],
        ],
        exercise: {
          prompt: 'What happens when an if condition evaluates to false and there is no else branch?',
          options: ['The if block is skipped', 'The program always stops', 'The condition changes to true'],
          answer: 0,
          explanation: 'The block is skipped; execution continues after the if statement.',
        },
      },
      {
        title: 'Functions and events',
        summary: 'Reuse logic and respond to a learner action.',
        content: [
          ['heading', 'Give a task a name'],
          ['paragraph', 'Functions group steps into a reusable operation. In a web page, event listeners let your code respond to actions such as a button click.'],
          ['code', 'function greet(name) {\n  return `Hello, ${name}!`;\n}\n\nbutton.addEventListener("click", () => {\n  message.textContent = greet("Alex");\n});'],
          ['paragraph', 'Update the page using textContent for plain text. Avoid inserting untrusted input as HTML.'],
        ],
        exercise: {
          prompt: 'Which API safely assigns plain text to an element?',
          options: ['textContent', 'innerHTML with user input', 'document.write'],
          answer: 0,
          explanation: 'textContent treats its value as text rather than parsing it as markup.',
        },
      },
    ],
    project: {
      title: 'Mini interactive planner',
      brief: 'Plan a small interactive page that lets a visitor add and complete a few tasks.',
      milestones: ['Sketch the interaction', 'Represent tasks as data', 'Test empty and completed states'],
    },
  },
  {
    slug: 'python-problem-solving',
    title: 'Python Problem Solving',
    category: 'programming',
    level: 'Beginner',
    estimatedMinutes: 360,
    description: 'Break problems into steps, then express your solution clearly in Python.',
    outcomes: ['Work with Python values', 'Repeat work with loops', 'Organize solutions with functions'],
    lessons: [
      {
        title: 'Names and data types',
        summary: 'Use variables to represent information in a problem.',
        content: [
          ['heading', 'Start with the information'],
          ['paragraph', 'Python variables refer to values. Strings hold text, integers hold whole numbers, and lists group ordered items.'],
          ['code', 'learner = "Alex"\ncompleted = 2\nnext_steps = ["read", "practice"]'],
          ['paragraph', 'Before coding, write down the inputs you have and the result you need.'],
        ],
        exercise: {
          prompt: 'Which Python value is a list?',
          options: ['["read", "practice"]', '"read, practice"', '2'],
          answer: 0,
          explanation: 'Square brackets create a list in Python.',
        },
      },
      {
        title: 'Repeat with loops',
        summary: 'Process each item in a collection.',
        content: [
          ['heading', 'Let the computer repeat'],
          ['paragraph', 'A for loop runs its body once for each item in an iterable. It helps avoid copy-pasting the same operation.'],
          ['code', 'for topic in topics:\n    print(topic)'],
          ['paragraph', 'Check the collection and the loop body carefully. A loop with no progress toward its stopping condition may never finish.'],
        ],
        exercise: {
          prompt: 'How many times does a for loop run when its list has four items?',
          options: ['Four times', 'Once', 'Forever'],
          answer: 0,
          explanation: 'The loop body runs once for each item in the list.',
        },
      },
      {
        title: 'Write a small function',
        summary: 'Name a reusable operation and return its result.',
        content: [
          ['heading', 'Turn steps into a function'],
          ['paragraph', 'Functions make solutions easier to reuse and test. Parameters represent inputs; return sends a result back to the caller.'],
          ['code', 'def minutes_to_hours(minutes):\n    return minutes / 60'],
          ['paragraph', 'Keep a function focused on one task, and choose names that describe what it returns or does.'],
        ],
        exercise: {
          prompt: 'What does return do inside a Python function?',
          options: ['Sends a result back to the caller', 'Repeats the function forever', 'Renames the function'],
          answer: 0,
          explanation: 'return ends the current function call and provides a result.',
        },
      },
    ],
    project: {
      title: 'Study session planner',
      brief: 'Plan a small command-line program that organizes study tasks and estimates time.',
      milestones: ['List the inputs and outputs', 'Represent tasks clearly', 'Test normal and empty plans'],
    },
  },
  {
    slug: 'data-thinking-python',
    title: 'Data Thinking with Python',
    category: 'data',
    level: 'Beginner',
    estimatedMinutes: 240,
    description: 'Ask a useful question, explore a dataset, and explain what you find.',
    outcomes: ['Ask answerable data questions', 'Summarize and compare values', 'Explain limits and uncertainty'],
    lessons: [
      {
        title: 'Ask a data question',
        summary: 'Define what you hope to learn before collecting data.',
        content: [
          ['heading', 'Start with curiosity'],
          ['paragraph', 'A focused question helps determine what data you need. Define the population, time range, and outcome so your question can be answered.'],
          ['code', 'Question: How did the weekly temperature range change?\nScope: One city, this month\nMeasure: Daily high minus daily low'],
          ['paragraph', 'Avoid collecting personal information unless it is necessary and you have a clear, appropriate reason.'],
        ],
        exercise: {
          prompt: 'What is the best first step before analyzing data?',
          options: ['Define a focused question', 'Make the most colorful chart', 'Remove inconvenient values'],
          answer: 0,
          explanation: 'A focused question guides the data and analysis choices.',
        },
      },
      {
        title: 'Summarize what you see',
        summary: 'Use simple summaries to understand the shape of your data.',
        content: [
          ['heading', 'Look before you conclude'],
          ['paragraph', 'Counts, minimums, maximums, and averages can reveal patterns. Averages can be affected by extreme values, so consider the full distribution.'],
          ['code', 'temperatures = [18, 20, 21, 28]\naverage = sum(temperatures) / len(temperatures)'],
          ['paragraph', 'Check missing values and units before comparing results.'],
        ],
        exercise: {
          prompt: 'Why might an average fail to describe a dataset well?',
          options: ['An extreme value can pull it away from most observations', 'It always removes every value', 'It can only be used for words'],
          answer: 0,
          explanation: 'A mean is sensitive to unusually high or low values.',
        },
      },
      {
        title: 'Share an honest finding',
        summary: 'Choose a clear chart and explain what it cannot prove.',
        content: [
          ['heading', 'Make the finding understandable'],
          ['paragraph', 'Choose a chart that fits the comparison. Label axes, show units, and include enough context to understand the source and time period.'],
          ['code', 'Finding: The median daily high was higher in week four.\nLimit: The sample covers one city and one month.'],
          ['paragraph', 'A pattern or correlation does not by itself prove that one factor caused another. State uncertainty and limitations plainly.'],
        ],
        exercise: {
          prompt: 'What should accompany a data claim?',
          options: ['Context and limitations', 'A guarantee that the pattern is universal', 'An unlabeled chart'],
          answer: 0,
          explanation: 'Context and limitations help readers interpret a finding responsibly.',
        },
      },
    ],
    project: {
      title: 'A week in data',
      brief: 'Explore a small public dataset and write a short, careful summary of one pattern.',
      milestones: ['Choose a question and dataset', 'Summarize a useful measure', 'Share a chart with limitations'],
    },
  },
  {
    slug: 'designing-for-the-web',
    title: 'Designing for the Web',
    category: 'web',
    level: 'Intermediate',
    estimatedMinutes: 270,
    description: 'Design clear interfaces with hierarchy, layout, and accessible interactions.',
    outcomes: ['Create a visual hierarchy', 'Choose layout patterns', 'Check common accessibility basics'],
    lessons: [
      {
        title: 'Create visual hierarchy',
        summary: 'Help people notice the most important information first.',
        content: [
          ['heading', 'Make the next step visible'],
          ['paragraph', 'Hierarchy comes from size, spacing, contrast, and placement. Use these cues consistently so people can scan a page and understand where to begin.'],
          ['code', 'Page title → short explanation → primary action → supporting details'],
          ['paragraph', 'More emphasis is not always more clarity. Reserve the strongest treatment for the most important action.'],
        ],
        exercise: {
          prompt: 'What is a useful way to make one primary action clear?',
          options: ['Give it consistent visual emphasis', 'Make every button equally bright', 'Hide its label'],
          answer: 0,
          explanation: 'Consistent emphasis helps people identify the primary action.',
        },
      },
      {
        title: 'Choose a flexible layout',
        summary: 'Use spacing and grids to group related information.',
        content: [
          ['heading', 'Let the content guide the layout'],
          ['paragraph', 'A grid can make relationships between cards clear. Use consistent spacing and let columns adapt to the available width.'],
          ['code', '.layout {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));\n  gap: 1.25rem;\n}'],
          ['paragraph', 'Avoid fixed widths that force users to scroll sideways. Check zoom and narrow screens, not just your design canvas.'],
        ],
        exercise: {
          prompt: 'What is a good reason to use a grid?',
          options: ['To align related content and manage space', 'To replace meaningful headings', 'To force a fixed width on every screen'],
          answer: 0,
          explanation: 'A grid organizes related content and adapts to available space.',
        },
      },
      {
        title: 'Design an accessible interaction',
        summary: 'Support keyboard, focus, contrast, and clear labels.',
        content: [
          ['heading', 'Accessibility is part of the design'],
          ['paragraph', 'Use native buttons and links, provide visible keyboard focus, label form fields, and keep text readable at zoom. Never use color as the only signal.'],
          ['code', '<button type="button" aria-pressed="false">Save for later</button>'],
          ['paragraph', 'Test the flow without a mouse. Clear labels and predictable focus help many people, not only people using assistive technology.'],
        ],
        exercise: {
          prompt: 'Which choice supports keyboard users?',
          options: ['A visible focus indicator', 'Removing focus outlines everywhere', 'Click-only controls'],
          answer: 0,
          explanation: 'A visible focus indicator shows which control is active on the keyboard.',
        },
      },
    ],
    project: {
      title: 'Accessible course card',
      brief: 'Design a course card that communicates level, effort, and a clear next action.',
      milestones: ['Sketch hierarchy and content', 'Build responsive layout', 'Check focus and contrast'],
    },
  },
  {
    slug: 'ai-concepts-clearly',
    title: 'AI Concepts, Clearly',
    category: 'data',
    level: 'Intermediate',
    estimatedMinutes: 180,
    description: 'Understand what machine learning can do, where it fails, and how to use it thoughtfully.',
    outcomes: ['Explain training data and models', 'Recognize evaluation limits', 'Consider privacy and impact'],
    lessons: [
      {
        title: 'How a model learns patterns',
        summary: 'Connect examples, training, and a model’s predictions.',
        content: [
          ['heading', 'A model learns from examples'],
          ['paragraph', 'In machine learning, a training process adjusts a model using examples. The resulting model can make predictions on new inputs, but it does not understand the world like a person.'],
          ['code', 'examples + learning method → model\nnew input + model → prediction'],
          ['paragraph', 'The quality and coverage of the examples matter. A model can reproduce patterns and gaps found in its data.'],
        ],
        exercise: {
          prompt: 'What does a trained model generally produce for a new input?',
          options: ['A prediction based on learned patterns', 'A guaranteed true fact', 'A complete explanation of its reasoning'],
          answer: 0,
          explanation: 'A model produces a prediction; it is not automatically a guarantee or explanation.',
        },
      },
      {
        title: 'Evaluate beyond accuracy',
        summary: 'Check the evaluation set and the cost of different errors.',
        content: [
          ['heading', 'Measure what matters'],
          ['paragraph', 'Accuracy can hide uneven performance across groups or types of cases. Evaluation should reflect the intended use and consider false positives, false negatives, and uncertainty.'],
          ['code', 'Before using a result:\n- Check the test examples\n- Compare relevant error types\n- Ask who is missing from the data'],
          ['paragraph', 'A benchmark score does not guarantee safe or useful behavior in a different setting.'],
        ],
        exercise: {
          prompt: 'Why might overall accuracy be insufficient?',
          options: ['It can hide different error rates or harms', 'It always shows the source of every error', 'It guarantees the system is fair'],
          answer: 0,
          explanation: 'A single aggregate score can hide important differences in error and impact.',
        },
      },
      {
        title: 'Use AI responsibly',
        summary: 'Protect private data and keep people accountable for decisions.',
        content: [
          ['heading', 'Tools do not replace responsibility'],
          ['paragraph', 'Consider what data a tool receives, how its output will be used, and who could be harmed by an error. Do not enter sensitive personal or confidential information into tools without approval.'],
          ['code', 'Helpful review:\n1. Is this use appropriate?\n2. Can a person verify the output?\n3. Is there a safe fallback?'],
          ['paragraph', 'Keep people involved in consequential decisions and make it possible to question or correct an outcome.'],
        ],
        exercise: {
          prompt: 'What is a responsible way to use an AI-generated answer?',
          options: ['Review it and verify important claims', 'Assume it is always correct', 'Share private data to improve the answer'],
          answer: 0,
          explanation: 'Generated output can be wrong, so important claims need human verification.',
        },
      },
    ],
    project: {
      title: 'Explain an AI system',
      brief: 'Choose an everyday AI use case and document its inputs, limits, and possible impacts.',
      milestones: ['Describe the use case', 'Identify an evaluation question', 'Explain safeguards and limitations'],
    },
  },
  {
    slug: 'git-github-collaboration',
    title: 'Git & GitHub Collaboration',
    category: 'programming',
    level: 'Beginner',
    estimatedMinutes: 210,
    description: 'Track changes, create branches, and collaborate safely on a shared project.',
    outcomes: ['Use Git snapshots and history', 'Create and merge branches', 'Review and share work on GitHub'],
    lessons: [
      {
        title: 'Create a reliable project history',
        summary: 'Use status, add, and commit to record meaningful changes.',
        content: [
          ['heading', 'A commit is a meaningful snapshot'],
          ['paragraph', 'Git tracks a project as a sequence of snapshots. Use a status check to see what changed, stage only the intended files, and commit a focused unit of work.'],
          ['code', 'git status\ngit add index.html\ngit commit -m "Add responsive page header"'],
          ['paragraph', 'Write commit messages that describe the result, not the act of saving. Keep each commit small enough to review and undo.'],
        ],
        exercise: {
          prompt: 'What does git add do?',
          options: ['Stages selected changes for the next commit', 'Deletes the working files', 'Uploads commits to GitHub'],
          answer: 0,
          explanation: 'git add places selected changes into the staging area.',
        },
      },
      {
        title: 'Work safely on branches',
        summary: 'Isolate new work and merge it when it is ready.',
        content: [
          ['heading', 'Branches organize parallel work'],
          ['paragraph', 'A branch gives a line of work an independent history. Create a branch for a feature, make commits, and switch only after the working tree is safe.'],
          ['code', 'git switch -c feature/course-card\ngit add .\ngit commit -m "Build course card"'],
          ['paragraph', 'Before merging, review the branch diff and test the result. Resolve conflicts by preserving the intended behavior from both sides.'],
        ],
        exercise: {
          prompt: 'Why is a feature branch useful?',
          options: ['It isolates work until it is ready', 'It prevents every merge conflict', 'It replaces project backups'],
          answer: 0,
          explanation: 'A branch lets work progress independently from the main line.',
        },
      },
      {
        title: 'Collaborate through pull requests',
        summary: 'Share changes, request review, and resolve feedback.',
        content: [
          ['heading', 'Review before merging'],
          ['paragraph', 'Push a branch to GitHub, open a pull request, and describe the problem, the change, and how to verify it. Reviewers can leave questions or line-specific suggestions.'],
          ['code', 'git push -u origin feature/course-card'],
          ['paragraph', 'Keep pull requests focused, respond to feedback, and rerun tests after changes. Do not commit secrets or credentials.'],
        ],
        exercise: {
          prompt: 'What is the purpose of a pull request review?',
          options: ['Inspect and improve changes before merge', 'Erase branch history', 'Automatically publish every commit'],
          answer: 0,
          explanation: 'A review gives teammates a chance to inspect and improve proposed changes.',
        },
      },
    ],
    project: {
      title: 'Collaborative course page',
      brief: 'Create a small course page in a branch, open a pull request, review changes, and merge the result.',
      milestones: ['Create and use a feature branch', 'Commit focused changes', 'Write and review a pull request'],
    },
  },
  {
    slug: 'sql-data-essentials',
    title: 'SQL Data Essentials',
    category: 'data',
    level: 'Beginner',
    estimatedMinutes: 240,
    description: 'Query tables, join useful records, and summarize data with clear SQL.',
    outcomes: ['Filter and sort rows', 'Join related tables', 'Aggregate and explain results'],
    lessons: [
      {
        title: 'Retrieve and filter rows',
        summary: 'Use SELECT, WHERE, and ORDER BY to answer a focused question.',
        content: [
          ['heading', 'Describe the rows you need'],
          ['paragraph', 'SELECT names the columns to return, FROM names the table, and WHERE filters rows. A query should state the result clearly enough to test.'],
          ['code', 'SELECT title, level\nFROM courses\nWHERE category = \'web\'\nORDER BY title;'],
          ['paragraph', 'Filter with parameterized queries in applications instead of inserting user input into SQL strings.'],
        ],
        exercise: {
          prompt: 'Which clause restricts rows before they are returned?',
          options: ['WHERE', 'ORDER BY', 'SELECT'],
          answer: 0,
          explanation: 'WHERE applies row-level conditions.',
        },
      },
      {
        title: 'Join related information',
        summary: 'Combine rows using shared keys and the right join type.',
        content: [
          ['heading', 'Relationships become joins'],
          ['paragraph', 'An inner join keeps matches between tables. A left join keeps all rows from the first table and adds matching rows from the second when available.'],
          ['code', 'SELECT users.name, orders.total\nFROM users\nLEFT JOIN orders ON orders.user_id = users.id;'],
          ['paragraph', 'Join on stable identifiers and inspect duplicate keys because they can increase result row counts.'],
        ],
        exercise: {
          prompt: 'Which join keeps every row from the left table?',
          options: ['LEFT JOIN', 'INNER JOIN', 'CROSS JOIN'],
          answer: 0,
          explanation: 'A left join preserves left-table rows even when no right-table match exists.',
        },
      },
      {
        title: 'Summarize with aggregates',
        summary: 'Count, group, and compare values without losing context.',
        content: [
          ['heading', 'Aggregate selected groups'],
          ['paragraph', 'COUNT, SUM, AVG, MIN, and MAX summarize values. GROUP BY creates one result per group, and HAVING filters grouped results.'],
          ['code', 'SELECT category, COUNT(*) AS course_count\nFROM courses\nGROUP BY category\nORDER BY course_count DESC;'],
          ['paragraph', 'Explain the grain of a result: one row might represent a course, a user, or a country-month.'],
        ],
        exercise: {
          prompt: 'What does HAVING filter?',
          options: ['Grouped aggregate results', 'Individual table columns', 'Database permissions'],
          answer: 0,
          explanation: 'HAVING applies conditions after aggregation.',
        },
      },
    ],
    project: {
      title: 'Learning dashboard database',
      brief: 'Design a small set of related tables and answer learner progress questions with SQL.',
      milestones: ['Define tables and keys', 'Write filtering queries', 'Summarize course and progress data'],
    },
  },
  {
    slug: 'typescript-for-web-apps',
    title: 'TypeScript for Web Apps',
    category: 'programming',
    level: 'Intermediate',
    estimatedMinutes: 270,
    description: 'Describe JavaScript values precisely and catch errors before your app runs.',
    outcomes: ['Add useful type annotations', 'Model objects and unions', 'Type safe DOM interactions'],
    lessons: [
      {
        title: 'Type values and functions',
        summary: 'Describe inputs and outputs so intent is visible.',
        content: [
          ['heading', 'Types document a boundary'],
          ['paragraph', 'TypeScript annotations describe the values a function accepts and returns. Start with public function boundaries, then let inference remove repetitive annotations.'],
          ['code', 'function greet(name: string): string {\n  return `Hello, ${name}!`;\n}'],
          ['paragraph', 'Avoid any unless a genuinely unknown value has been isolated and checked.'],
        ],
        exercise: {
          prompt: 'What is the purpose of a return type annotation?',
          options: ['Describe the value a function returns', 'Change the runtime return value', 'Disable JavaScript validation'],
          answer: 0,
          explanation: 'A return type documents the expected result and enables static checks.',
        },
      },
      {
        title: 'Model data with interfaces',
        summary: 'Represent records, optional fields, and repeated values.',
        content: [
          ['heading', 'Give application data a shape'],
          ['paragraph', 'Interfaces and type aliases describe objects. Use optional properties for fields that may be absent and unions when a value has a small set of valid forms.'],
          ['code', 'type CourseStatus = "draft" | "published";\ninterface Course {\n  title: string;\n  status: CourseStatus;\n  publishedAt?: string;\n}'],
          ['paragraph', 'Model facts that should be true, not every property a backend happens to send.'],
        ],
        exercise: {
          prompt: 'What does a union such a "draft" | "published" express?',
          options: ['The value may be either named string', 'The value can be any string', 'The property must be missing'],
          answer: 0,
          explanation: 'The union restricts the value to the listed alternatives.',
        },
      },
      {
        title: 'Handle uncertain DOM values',
        summary: 'Narrow element and API results before using them.',
        content: [
          ['heading', 'The DOM may not contain an element'],
          ['paragraph', 'DOM lookup methods often return null. Check for the element before reading or updating it, and use a specific element type when the markup guarantees it.'],
          ['code', 'const button = document.querySelector<HTMLButtonElement>("#save");\nif (!button) throw new Error("Save button missing");\nbutton.disabled = true;'],
          ['paragraph', 'Runtime checks remain necessary even when TypeScript types look correct.'],
        ],
        exercise: {
          prompt: 'Why can document.querySelector return null?',
          options: ['The page may not contain a matching element', 'The selector is always invalid', 'TypeScript converts HTML to text'],
          answer: 0,
          explanation: 'DOM lookup can find no matching element, so null is a valid result.',
        },
      },
    ],
    project: {
      title: 'Type-safe course catalog',
      brief: 'Convert a course catalog interaction to TypeScript and model course, lesson, and progress data.',
      milestones: ['Define the application types', 'Type DOM and event handlers', 'Check the project with the compiler'],
    },
  },
];

const COURSE_NOTES = {
  'html-css-foundations': 'Build the document structure first, then style it and test it at narrow and wide screen sizes.',
  'javascript-for-beginners': 'Trace how each value changes, and test decisions with ordinary, empty, and unexpected inputs.',
  'python-problem-solving': 'Break a problem into inputs, small transformations, and a result you can verify with examples.',
  'data-thinking-python': 'Keep the question, data source, units, and limitations beside every summary you share.',
  'designing-for-the-web': 'Review hierarchy, responsive layout, and keyboard access together as one complete experience.',
  'ai-concepts-clearly': 'Treat model output as a prediction that needs context, verification, and human accountability.',
  'git-github-collaboration': 'Keep commits focused, branches isolated, and review changes before they merge.',
  'sql-data-essentials': 'Define the question and row grain before choosing filters, joins, and aggregates.',
  'typescript-for-web-apps': 'Type application boundaries, narrow uncertain values, and keep runtime checks alongside static types.',
};

const LESSON_VISUALS = {
  'html-css-foundations-lesson-1': {
    title: 'Build a meaningful page',
    steps: [
      ['Identify the content', 'Know what the page needs to say.'],
      ['Choose semantic elements', 'Give each part a clear purpose.'],
      ['Check the reading order', 'Make the outline easy to follow.'],
    ],
  },
  'html-css-foundations-lesson-2': {
    title: 'From rule to readable design',
    steps: [
      ['Select the elements', 'Target a reusable class.'],
      ['Add clear CSS rules', 'Tune spacing, type, and contrast.'],
      ['Review the result', 'Check focus and visual hierarchy.'],
    ],
  },
  'html-css-foundations-lesson-3': {
    title: 'Make layouts adapt',
    steps: [
      ['Start with flexible content', 'Let items use available space.'],
      ['Adapt when needed', 'Add breakpoints for real layout needs.'],
      ['Test different screens', 'Check zoom, width, and orientation.'],
    ],
  },
  'javascript-for-beginners-lesson-1': {
    title: 'Give data a useful name',
    steps: [
      ['Choose a value', 'Text, numbers, and true-or-false states.'],
      ['Name the binding', 'Use const or let for its intended role.'],
      ['Trace the result', 'Follow the value as your code runs.'],
    ],
  },
  'javascript-for-beginners-lesson-2': {
    title: 'Follow a decision',
    steps: [
      ['Check a condition', 'Compare the current value.'],
      ['Choose a branch', 'Run the matching block of code.'],
      ['Test both outcomes', 'Include boundary and unusual cases.'],
    ],
  },
  'javascript-for-beginners-lesson-3': {
    title: 'Turn an action into a response',
    steps: [
      ['Listen for an event', 'Wait for a meaningful user action.'],
      ['Call a function', 'Reuse a named sequence of steps.'],
      ['Update the page safely', 'Show plain text with textContent.'],
    ],
  },
  'python-problem-solving-lesson-1': {
    title: 'Represent a problem with data',
    steps: [
      ['List the information', 'Separate inputs from expected results.'],
      ['Choose a data type', 'Use strings, numbers, or collections.'],
      ['Inspect your values', 'Check names and sample inputs.'],
    ],
  },
  'python-problem-solving-lesson-2': {
    title: 'Repeat work with a loop',
    steps: [
      ['Choose an iterable', 'Start with the items to process.'],
      ['Run one clear step', 'Handle the current item in the body.'],
      ['Check every case', 'Verify empty and short collections.'],
    ],
  },
  'python-problem-solving-lesson-3': {
    title: 'Package a solution in a function',
    steps: [
      ['Name the task', 'Give the function one clear purpose.'],
      ['Accept parameters', 'Make the required inputs explicit.'],
      ['Return a result', 'Test useful and edge-case inputs.'],
    ],
  },
  'data-thinking-python-lesson-1': {
    title: 'Turn curiosity into a data question',
    steps: [
      ['State the question', 'Make it specific and answerable.'],
      ['Define the scope', 'Choose population, time, and measure.'],
      ['Check the data need', 'Collect only what is appropriate.'],
    ],
  },
  'data-thinking-python-lesson-2': {
    title: 'Summarize without hiding the shape',
    steps: [
      ['Inspect the values', 'Look for gaps, units, and extremes.'],
      ['Calculate a summary', 'Choose a measure that fits the question.'],
      ['Compare with context', 'Check how the distribution affects it.'],
    ],
  },
  'data-thinking-python-lesson-3': {
    title: 'Share a careful finding',
    steps: [
      ['Show the evidence', 'Choose and label a suitable chart.'],
      ['Explain the context', 'Include source, scope, and time period.'],
      ['State the limitation', 'Separate patterns from causal claims.'],
    ],
  },
  'designing-for-the-web-lesson-1': {
    title: 'Guide attention with hierarchy',
    steps: [
      ['Choose the priority', 'Decide what matters most to the visitor.'],
      ['Use visual cues', 'Apply size, spacing, and contrast.'],
      ['Check the next step', 'Make the primary action easy to spot.'],
    ],
  },
  'designing-for-the-web-lesson-2': {
    title: 'Organize content with a flexible layout',
    steps: [
      ['Group related content', 'Start from the information structure.'],
      ['Choose a layout system', 'Use grid or flexbox where it fits.'],
      ['Test the reading flow', 'Check narrow screens and zoom.'],
    ],
  },
  'designing-for-the-web-lesson-3': {
    title: 'Make an interaction accessible',
    steps: [
      ['Use a suitable control', 'Prefer native buttons and links.'],
      ['Expose a clear name', 'Label controls and show keyboard focus.'],
      ['Test different ways', 'Try keyboard, zoom, and strong contrast.'],
    ],
  },
  'ai-concepts-clearly-lesson-1': {
    title: 'From examples to predictions',
    steps: [
      ['Prepare examples', 'Data represents selected past cases.'],
      ['Train a model', 'A method adjusts patterns from examples.'],
      ['Review predictions', 'New inputs can still produce mistakes.'],
    ],
  },
  'ai-concepts-clearly-lesson-2': {
    title: 'Evaluate more than one score',
    steps: [
      ['Choose representative data', 'Keep evaluation separate from training.'],
      ['Measure different errors', 'Compare metrics that fit the task.'],
      ['Consider the impact', 'Ask who bears each kind of mistake.'],
    ],
  },
  'ai-concepts-clearly-lesson-3': {
    title: 'Use AI with accountability',
    steps: [
      ['Understand the use case', 'Consider data, people, and possible harms.'],
      ['Set safeguards', 'Protect privacy and define human oversight.'],
      ['Monitor and respond', 'Review outcomes and correct failures.'],
    ],
  },
  'git-github-collaboration-lesson-1': {
    title: 'Build a clear commit history',
    steps: [
      ['Inspect the working tree', 'Check which files changed and why.'],
      ['Stage the intended changes', 'Add only the work for this snapshot.'],
      ['Commit with purpose', 'Write a useful result-focused message.'],
    ],
  },
  'git-github-collaboration-lesson-2': {
    title: 'Move work between branches',
    steps: [
      ['Create an isolated branch', 'Keep feature work separate from main.'],
      ['Review and test the diff', 'Check behavior before merging.'],
      ['Resolve conflicts deliberately', 'Preserve both intended changes safely.'],
    ],
  },
  'git-github-collaboration-lesson-3': {
    title: 'Review changes together',
    steps: [
      ['Push the feature branch', 'Share it for a structured review.'],
      ['Describe and discuss the PR', 'Explain purpose and verification.'],
      ['Merge only after checks', 'Keep the shared branch healthy.'],
    ],
  },
  'sql-data-essentials-lesson-1': {
    title: 'Write a focused query',
    steps: [
      ['Choose the result columns', 'Define what a row will contain.'],
      ['Filter the source rows', 'Apply the question with WHERE.'],
      ['Make the order explicit', 'Use ORDER BY and inspect results.'],
    ],
  },
  'sql-data-essentials-lesson-2': {
    title: 'Combine related tables',
    steps: [
      ['Find the shared key', 'Name the relationship clearly.'],
      ['Choose a join type', 'Keep all or only matching rows deliberately.'],
      ['Check the row count', 'Watch for unexpected duplicate matches.'],
    ],
  },
  'sql-data-essentials-lesson-3': {
    title: 'Explain an aggregate',
    steps: [
      ['Choose the aggregate', 'Count, sum, average, or find extremes.'],
      ['Define the groups', 'Use GROUP BY to set the result grain.'],
      ['Filter grouped values', 'Use HAVING and preserve context.'],
    ],
  },
  'typescript-for-web-apps-lesson-1': {
    title: 'Describe value boundaries',
    steps: [
      ['Annotate public inputs', 'Make accepted values visible.'],
      ['Annotate useful outputs', 'Document what callers receive.'],
      ['Let inference fill repetition', 'Keep only valuable annotations.'],
    ],
  },
  'typescript-for-web-apps-lesson-2': {
    title: 'Model application records',
    steps: [
      ['Name the fields', 'Describe stable application data.'],
      ['Represent missing values', 'Use optional properties deliberately.'],
      ['Constrain alternatives', 'Use unions for known states.'],
    ],
  },
  'typescript-for-web-apps-lesson-3': {
    title: 'Narrow uncertain values safely',
    steps: [
      ['Check null and unknown', 'Do not assume browser or API data exists.'],
      ['Narrow to a specific type', 'Use guards and element generics.'],
      ['Keep runtime fallbacks', 'Provide a clear error or safe state.'],
    ],
  },
};

  const STUDY_NOTES = typeof module !== 'undefined' && module.exports
    ? require('./study-notes')
    : root.LearnBuildStudyNotes;
  const OFFLINE_CATALOG = CATALOG.map((course) => ({
    id: `course-${course.slug}`,
    slug: course.slug,
    title: course.title,
    description: course.description,
    note: COURSE_NOTES[course.slug],
    category: course.category,
    level: course.level,
    estimatedMinutes: course.estimatedMinutes,
    outcomes: course.outcomes,
    lessonCount: course.lessons.length,
    completedLessons: 0,
    enrolled: false,
    bookmarked: false,
    progress: 0,
    modules: [{
      id: `${course.slug}-module-1`,
      title: 'Core concepts',
      lessons: course.lessons.map((lesson, index) => ({
        id: `${course.slug}-lesson-${index + 1}`,
        moduleId: `${course.slug}-module-1`,
        title: lesson.title,
        summary: lesson.summary,
        content: lesson.content,
        notes: STUDY_NOTES[course.slug]?.[index] || [],
        position: index + 1,
        estimatedMinutes: Math.max(10, Math.round(course.estimatedMinutes / course.lessons.length)),
        completed: false,
        exercise: {
          prompt: lesson.exercise.prompt,
          options: lesson.exercise.options,
          explanation: lesson.exercise.explanation,
        },
      })),
    }],
    project: {
      id: `project-${course.slug}`,
      title: course.project.title,
      brief: course.project.brief,
      milestones: course.project.milestones,
    },
  }));
  const data = { CATALOG, COURSE_NOTES, OFFLINE_CATALOG, LESSON_VISUALS };
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  else root.LearnBuildCourseCatalog = data;
})(globalThis);
