"""UrbanScope SQLAlchemy models.

Importing this package registers every model on the shared Base metadata,
which is required for Alembic autogenerate and mapper configuration.
Tables follow README/DATABASE_DESIGN.md naming conventions (§7).
"""

from app.models.identity import User, UserPreference  # noqa: F401
from app.models.business import BusinessCategory, BusinessProfile  # noqa: F401
from app.models.data import DataSource, DatasetVersion  # noqa: F401
from app.models.ingest import ImportJob, RoadSegment  # noqa: F401
from app.models.research import ResearchNote, ResearchProject, SavedLocation  # noqa: F401
from app.models.geography import GeographicArea, PointOfInterest, PopulationGridCell  # noqa: F401
from app.models.discovery import CandidateLocation, DiscoverySearch  # noqa: F401
from app.models.scoring import ScoringConfig, ScoringFactor  # noqa: F401
from app.models.analysis import AnalysisDatasetReference, AnalysisFactor, LocationAnalysis  # noqa: F401
from app.models.comparison import ComparisonItem, LocationComparison  # noqa: F401
from app.models.ai import AiConversation, AiMessage  # noqa: F401

__all__ = [
    "User",
    "UserPreference",
    "BusinessCategory",
    "BusinessProfile",
    "DataSource",
    "DatasetVersion",
    "RoadSegment",
    "ImportJob",
    "ResearchProject",
    "ResearchNote",
    "SavedLocation",
    "GeographicArea",
    "PointOfInterest",
    "PopulationGridCell",
    "DiscoverySearch",
    "CandidateLocation",
    "ScoringConfig",
    "ScoringFactor",
    "LocationAnalysis",
    "AnalysisFactor",
    "AnalysisDatasetReference",
    "LocationComparison",
    "ComparisonItem",
    "AiConversation",
    "AiMessage",
]
