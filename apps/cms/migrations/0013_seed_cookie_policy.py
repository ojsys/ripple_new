"""
Publish a cookie policy that describes the cookies the site actually sets.

Until now /cms/cookie-policy/ fell back to a generic web template that described Google
Analytics and product sales (neither applies) and gave a misspelt contact address. The
page now lives in the CMS like the other policies, so staff can edit it in admin. Only
created when no cookie policy exists, so an edited one is never overwritten.
"""

from django.db import migrations

CONTENT = """
<h2>What cookies are</h2>
<p>Cookies are small text files a website stores in your browser. We use as few as we can, and only to keep the site working and secure.</p>

<h2>Cookies we set</h2>
<ul>
<li><strong>sessionid</strong>: keeps you signed in as you move between pages. It is removed when you log out or when it expires.</li>
<li><strong>csrftoken</strong>: protects the forms you submit from being forged by other websites.</li>
<li><strong>messages</strong>: carries a one-time notice (for example “Profile updated”) from one page to the next, then is removed.</li>
</ul>
<p>We also keep a short list of notices you have dismissed in your browser’s session storage. It is cleared when you close the tab.</p>
<p>We do not use advertising or analytics cookies.</p>

<h2>Cookies set by others</h2>
<ul>
<li><strong>Paystack</strong>: when you pay, you are taken to Paystack’s checkout, which sets its own cookies under its own policy.</li>
<li><strong>Google Maps</strong>: the map on our contact page is provided by Google, which may set cookies when the map loads.</li>
</ul>

<h2>Managing cookies</h2>
<p>You can block or delete cookies in your browser settings. If you block our cookies you will not be able to sign in or submit forms.</p>

<h2>Contact</h2>
<p>Questions about this policy? Write to us through our <a href="/cms/contact/">contact page</a>.</p>
"""


def seed(apps, schema_editor):
    LegalPage = apps.get_model("cms", "LegalPage")
    if not LegalPage.objects.filter(page_type="cookie_policy").exists():
        LegalPage.objects.create(
            page_type="cookie_policy",
            title="Cookie Policy",
            subtitle="The cookies StartUpRipple uses and why.",
            content=CONTENT.strip(),
            version="1.0",
            is_published=True,
            show_table_of_contents=False,
        )


def unseed(apps, schema_editor):
    # Only remove it if it is still exactly what this migration created.
    LegalPage = apps.get_model("cms", "LegalPage")
    LegalPage.objects.filter(
        page_type="cookie_policy", content=CONTENT.strip()
    ).delete()


class Migration(migrations.Migration):
    dependencies = [("cms", "0012_rename_legal_page_types")]
    operations = [migrations.RunPython(seed, unseed)]
