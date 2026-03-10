from typing import List
from langchain_openai import OpenAIEmbeddings
from langchain_core.documents import Document
from app.rag.qdrant import qdrant_manager
from app.core.config import settings


class _SimpleRetriever:
    """Minimal retriever wrapper with an .invoke() interface for LangChain chains."""

    def __init__(self, search_fn, k: int):
        self._search_fn = search_fn
        self._k = k

    def invoke(self, query: str) -> List[Document]:
        return self._search_fn(query, self._k)


class RAGRetriever:
    def __init__(self):
        self.embeddings = OpenAIEmbeddings(
            api_key=settings.OPENAI_API_KEY,
            model="text-embedding-3-small"
        )
        self.client = qdrant_manager.get_client()
        self.collection_name = settings.QDRANT_COLLECTION_NAME

    def similarity_search(self, query: str, k: int = 4) -> List[Document]:
        """Embed query and search via qdrant-client v1.x query_points API."""
        query_vector = self.embeddings.embed_query(query)

        response = self.client.query_points(
            collection_name=self.collection_name,
            query=query_vector,
            limit=k,
        )

        documents = []
        for point in response.points:
            payload = point.payload or {}
            page_content = payload.get("page_content", "")
            metadata = {k: v for k, v in payload.items() if k != "page_content"}
            documents.append(Document(page_content=page_content, metadata=metadata))

        return documents

    def get_retriever(self, search_kwargs: dict = {"k": 4}) -> _SimpleRetriever:
        k = search_kwargs.get("k", 4)
        return _SimpleRetriever(self.similarity_search, k)


rag_retriever = RAGRetriever()
