"""Serializers for the React frontend (read-mostly, public discovery + session)."""

from rest_framework import serializers

from apps.core.sanitize import clean_html
from apps.projects.models import Category, Project, Reward, Update


def media_url(request, field):
    """Absolute-path URL for an ImageField/FileField, or None when empty."""
    if not field:
        return None
    try:
        return field.url
    except ValueError:
        return None


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name"]


class RewardSerializer(serializers.ModelSerializer):
    class Meta:
        model = Reward
        fields = ["id", "title", "description", "amount"]


class UpdateSerializer(serializers.ModelSerializer):
    content = serializers.SerializerMethodField()

    class Meta:
        model = Update
        fields = ["id", "title", "content", "created_at"]

    def get_content(self, obj):
        return clean_html(obj.content)


class CreatorSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.SerializerMethodField()
    avatar = serializers.SerializerMethodField()

    def get_name(self, user):
        return user.get_full_name() or user.username

    def get_avatar(self, user):
        return media_url(self.context.get("request"), user.profile_image)


class ProjectCardSerializer(serializers.ModelSerializer):
    """Compact shape used by cards in lists and the home page."""

    image = serializers.SerializerMethodField()
    category = serializers.CharField(source="category.name", default=None)
    total_raised = serializers.SerializerMethodField()
    percent_funded = serializers.SerializerMethodField()
    days_remaining = serializers.IntegerField(read_only=True)
    creator = CreatorSerializer(read_only=True)

    class Meta:
        model = Project
        fields = [
            "id",
            "slug",
            "title",
            "short_description",
            "image",
            "category",
            "location",
            "listing_type",
            "financing_type",
            "company_name",
            "funding_goal",
            "total_raised",
            "percent_funded",
            "days_remaining",
            "deadline",
            "created_at",
            "is_featured",
            "stage",
            "risk_level",
            "equity_offered",
            "interest_rate",
            "creator",
        ]

    def get_image(self, obj):
        return media_url(self.context.get("request"), obj.image)

    def get_total_raised(self, obj):
        return obj.get_total_raised()

    def get_percent_funded(self, obj):
        return round(float(obj.get_percent_funded()), 1)


class ProjectDetailSerializer(ProjectCardSerializer):
    funding_type = serializers.CharField(source="funding_type.name", default=None)
    backers_count = serializers.SerializerMethodField()
    rewards = RewardSerializer(many=True, read_only=True)
    updates = serializers.SerializerMethodField()
    is_owner = serializers.SerializerMethodField()
    description = serializers.SerializerMethodField()

    class Meta(ProjectCardSerializer.Meta):
        fields = ProjectCardSerializer.Meta.fields + [
            "description",
            "video_url",
            "funding_type",
            "status",
            "valuation",
            "repayment_period_months",
            "use_of_funds",
            "srt_enabled",
            "expected_return_rate",
            "investment_duration_months",
            "minimum_investment",
            "maximum_investment",
            "backers_count",
            "rewards",
            "updates",
            "is_owner",
        ]

    def get_description(self, obj):
        # Sanitized on the way out too, so stories saved by the legacy form are safe.
        return clean_html(obj.description)

    def get_backers_count(self, obj):
        return obj.get_backers_count()

    def get_updates(self, obj):
        return UpdateSerializer(obj.updates.order_by("-created_at"), many=True).data

    def get_is_owner(self, obj):
        request = self.context.get("request")
        return bool(
            request
            and request.user.is_authenticated
            and obj.creator_id == request.user.id
        )
