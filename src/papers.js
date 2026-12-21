export const papers = [
	{
		id: "aios",
		title: "AIOS: LLM Agent Operating System",
		authors: "Kai Mei et al.",
		year: 2025,
		venue: "COLM",
		tags: ["AI agents", "Operating systems", "AIOS"],
		abstract:
			"AIOS explores an operating-system layer designed around large language model agents, with services for memory, planning, tool use and task execution.",
		type: "Research",
		source: "https://arxiv.org/abs/2403.16971",
		problem: "Multiple agents compete for the same model, tools and memory.",
		approach:
			"A kernel schedules agent requests and manages their context and access to resources.",
		finding:
			"In the authors’ concurrency experiments, scheduling reduced the time agents spent waiting.",
		question:
			"Which scheduling policy keeps short requests responsive during long tool calls?",
	},
	{
		id: "lsfs",
		title: "From Commands to Prompts: LLM-based Semantic File System for AIOS",
		authors: "Zeru Shi et al.",
		year: 2025,
		venue: "ICLR",
		tags: ["Semantic file system", "AIOS", "Retrieval"],
		abstract:
			"A semantic file system organizes resources around meaning and relationships so agents can retrieve context without depending on exact paths or filenames.",
		type: "Research",
		source:
			"https://proceedings.iclr.cc/paper_files/paper/2025/file/517eb19e99947f60afff0cf93e451825-Paper-Conference.pdf",
		problem:
			"A user may remember a document’s contents but forget its location.",
		approach:
			"LSFS interprets natural language requests and maintains an index alongside the file system.",
		finding:
			"The paper evaluates file retrieval and actions such as grouping and rolling back changes.",
		question:
			"How quickly can a semantic index catch up after a large batch of edits?",
	},
	{
		id: "arena",
		title: "Windows Agent Arena: Evaluating Multi-Modal OS Agents at Scale",
		authors: "Rogerio Bonatti et al.",
		year: 2025,
		venue: "ICML",
		tags: ["AI agents", "Operating systems", "Benchmark"],
		abstract:
			"A benchmark for evaluating multimodal agents on realistic computer tasks, highlighting the gap between agent automation and human performance.",
		type: "Benchmark",
		source: "https://proceedings.mlr.press/v267/bonatti25a.html",
		problem: "Desktop work requires many linked actions across applications.",
		approach:
			"The benchmark runs Windows tasks in parallel virtual machines and checks the resulting state.",
		finding:
			"In this evaluation the best tested agent completed 19.5% of tasks, compared with 74.5% for people.",
		question:
			"Which tasks fail because of visual grounding, and which fail because of planning?",
	},
	{
		id: "ragas",
		title: "RAGAS: Automated Evaluation of Retrieval Augmented Generation",
		authors: "Shahul Es et al.",
		year: 2024,
		venue: "EACL",
		tags: ["RAG", "Evaluation"],
		abstract:
			"An evaluation framework for measuring faithfulness, answer relevance and retrieval quality in retrieval-augmented generation systems.",
		type: "Framework",
		doi: "10.18653/v1/2024.eacl-demo.16",
		source: "https://aclanthology.org/2024.eacl-demo.16/",
		problem:
			"Producing reference answers for each retrieval experiment is expensive.",
		approach:
			"RAGAs scores the retrieved context, the answer’s relevance and its faithfulness to the context.",
		finding:
			"The authors compare automated judgements with human preferences on individual evaluation dimensions.",
		question:
			"When does an automated judge favor a fluent answer over a well-supported one?",
	},
	{
		id: "toolformer",
		title: "Toolformer: Language Models Can Teach Themselves to Use Tools",
		authors: "Timo Schick et al.",
		year: 2023,
		venue: "NeurIPS",
		tags: ["Tool use", "Language models", "AI agents"],
		abstract:
			"Shows how language models can learn to decide when and how to call external tools, enabling more useful task-oriented behavior.",
		type: "Research",
		doi: "10.52202/075280-2997",
		source:
			"https://proceedings.neurips.cc/paper/2023/hash/d842425e4bf79ba039352da0f658a906-Abstract-Conference.html",
		problem:
			"Language models struggle with calculation and access to up-to-date information.",
		approach:
			"The model proposes API calls and keeps training examples where the return value improves prediction.",
		finding:
			"The trained model improved on several zero-shot tasks, including arithmetic.",
		question:
			"How well does learned tool selection transfer to unfamiliar APIs?",
	},
	{
		id: "rag",
		title: "Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks",
		authors: "Patrick Lewis et al.",
		year: 2020,
		venue: "NeurIPS",
		tags: ["RAG", "Retrieval"],
		abstract:
			"Introduces retrieval-augmented generation by combining parametric generation with non-parametric memory for knowledge-intensive tasks.",
		type: "Research",
		source:
			"https://proceedings.neurips.cc/paper/2020/file/6b493230205f780e1bc26945df7481e5-Paper.pdf",
		problem: "Knowledge in trained model weights is hard to inspect or update.",
		approach:
			"A retriever selects passages from a Wikipedia index for a sequence generator.",
		finding:
			"The authors report gains on open-domain question answering over their parametric baselines.",
		question:
			"What happens when a high-ranked passage conflicts with other retrieved evidence?",
	},
];
