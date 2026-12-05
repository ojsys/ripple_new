"""
The LegalPage page_type choices were renamed (terms -> terms_of_service, ...) without
migrating existing rows, so the seeded legal documents stopped being found and visitors
got the generic placeholder templates instead. Point the rows at the new names.
"""

from django.db import migrations

RENAMES = [
    ("terms", "terms_of_service"),
    ("investment_risk", "investor_terms"),
    ("privacy", "privacy_policy"),
    ("cookie", "cookie_policy"),
]


def forwards(apps, schema_editor):
    LegalPage = apps.get_model("cms", "LegalPage")
    for old, new in RENAMES:
        if not LegalPage.objects.filter(page_type=new).exists():
            LegalPage.objects.filter(page_type=old).update(page_type=new)


def backwards(apps, schema_editor):
    LegalPage = apps.get_model("cms", "LegalPage")
    for old, new in RENAMES:
        if not LegalPage.objects.filter(page_type=old).exists():
            LegalPage.objects.filter(page_type=new).update(page_type=old)


class Migration(migrations.Migration):
    dependencies = [("cms", "0011_show_alumni_section")]
    operations = [migrations.RunPython(forwards, backwards)]
