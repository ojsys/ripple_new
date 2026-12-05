from ckeditor.fields import RichTextField
from django.core.exceptions import ValidationError
from django.db import models


class TeamMember(models.Model):
    name = models.CharField(max_length=100)
    position = models.CharField(max_length=100)
    bio = RichTextField()
    image = models.ImageField(upload_to="team/", blank=True)
    linkedin_url = models.URLField(blank=True)
    email = models.EmailField(blank=True, help_text="Contact email for the team member")
    is_active = models.BooleanField(
        default=True, help_text="Indicate if the team member is currently active"
    )
    is_visible = models.BooleanField(
        default=True,
        help_text="Indicate if the team member should be visible on the site",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order"]

    def __str__(self):
        return self.name


class AboutPage(models.Model):
    title = models.CharField(max_length=200)
    content = RichTextField()
    mission = models.TextField()
    vision = models.TextField()
    core_values = RichTextField()
    about_image = models.ImageField(upload_to="about/", blank=True)
    about_video = models.FileField(upload_to="about/videos/", blank=True)
    about_video_thumbnail = models.ImageField(upload_to="about/thumbnails/", blank=True)
    about_video_description = models.TextField(blank=True)
    about_video_url = models.URLField(blank=True)
    about_video_embed_code = models.TextField(
        blank=True, help_text="Embed code for the video, e.g., from YouTube"
    )
    team_members = models.ManyToManyField(TeamMember, blank=True)
    last_updated = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.title

    class Meta:
        verbose_name_plural = "About Page Content"


class SiteSettings(models.Model):
    site_name = models.CharField(max_length=100, default="StartUpRipples")
    logo = models.ImageField(upload_to="site/logo/", blank=True)
    favicon = models.ImageField(upload_to="site/favicon/", blank=True)
    primary_color = models.CharField(max_length=7, default="#28a745")
    secondary_color = models.CharField(max_length=7, default="#2c3e50")

    # Registration Fee Settings
    founder_registration_fee = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=5.00,
        help_text="Registration fee for Founders in USD",
    )
    investor_registration_fee = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=25.00,
        help_text="Registration fee for Investors in USD",
    )
    usd_to_ngn_rate = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=1600.00,
        help_text="Exchange rate: 1 USD = X NGN",
    )

    # Singleton implementation
    def save(self, *args, **kwargs):
        if not self.pk and SiteSettings.objects.exists():
            raise ValidationError("Only one SiteSettings instance can exist")
        super().save(*args, **kwargs)

    @classmethod
    def load(cls):
        obj, created = cls.objects.get_or_create(pk=1)
        return obj

    def __str__(self):
        return "Site Settings"

    class Meta:
        verbose_name_plural = "Site Settings"


class HeroSlider(models.Model):
    title = models.CharField(max_length=255, blank=True)
    subtitle = models.TextField(blank=True)
    image = models.ImageField(upload_to="slider_images/")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.title or f"Slider {self.id}"


class HeaderLink(models.Model):
    site_settings = models.ForeignKey(
        SiteSettings, on_delete=models.CASCADE, related_name="header_links"
    )
    title = models.CharField(max_length=50)
    url = models.CharField(max_length=200)
    order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["order"]


class FooterSection(models.Model):
    site_settings = models.ForeignKey(
        SiteSettings, on_delete=models.CASCADE, related_name="footer_sections"
    )
    title = models.CharField(max_length=50)
    content = models.TextField(help_text="HTML content")
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order"]


class ThemeSettings(models.Model):
    primary_color = models.CharField(max_length=7, default="#28a745")
    secondary_color = models.CharField(max_length=7, default="#2c3e50")
    custom_css = models.TextField(blank=True)

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def load(cls):
        obj, created = cls.objects.get_or_create(pk=1)
        return obj


class Announcement(models.Model):
    message = models.TextField()
    start_date = models.DateTimeField()
    end_date = models.DateTimeField()
    is_active = models.BooleanField(default=True)
    style = models.CharField(
        max_length=20,
        choices=[
            ("info", "Info (Blue)"),
            ("alert", "Alert (Red)"),
            ("success", "Success (Green)"),
        ],
        default="info",
    )


class SocialMediaLink(models.Model):
    site_settings = models.ForeignKey(
        SiteSettings, on_delete=models.CASCADE, related_name="social_links"
    )

    PLATFORM_CHOICES = [
        ("facebook", "Facebook"),
        ("twitter", "Twitter"),
        ("linkedin", "LinkedIn"),
        ("instagram", "Instagram"),
        ("youtube", "YouTube"),
    ]

    platform = models.CharField(max_length=20, choices=PLATFORM_CHOICES)
    url = models.URLField()
    icon_class = models.CharField(max_length=50, blank=True, null=True)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order"]

    def get_icon_class(self):
        """Returns the Font Awesome icon class for the platform."""
        icon_map = {
            "facebook": "fab fa-facebook-f",
            "twitter": "fab fa-twitter",
            "linkedin": "fab fa-linkedin-in",
            "instagram": "fab fa-instagram",
            "youtube": "fab fa-youtube",
        }
        return self.icon_class or icon_map.get(
            self.platform, "fas fa-share-alt"
        )  # Default if custom icon not provided


class SEOSettings(models.Model):
    meta_title = models.CharField(max_length=60, blank=True)
    meta_description = models.TextField(max_length=160, blank=True)
    meta_keywords = models.CharField(max_length=255, blank=True)
    og_image = models.ImageField(upload_to="seo/", blank=True)

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def load(cls):
        obj, created = cls.objects.get_or_create(pk=1)
        return obj


class Testimonial(models.Model):
    name = models.CharField(max_length=100)
    position = models.CharField(max_length=100)
    company = models.CharField(max_length=100, blank=True, null=True)
    image = models.ImageField(upload_to="testimonials/", blank=True, null=True)
    content = models.TextField()
    rating = models.IntegerField(default=5, choices=[(i, i) for i in range(1, 6)])
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.name} - {self.position}"

    class Meta:
        ordering = ["-created_at"]


class Contact(models.Model):
    name = models.CharField(max_length=100)
    email = models.EmailField()
    subject = models.CharField(max_length=255)
    message = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.name} - {self.subject}"

    class Meta:
        ordering = ["-created_at"]


class HomePage(models.Model):
    """CMS model for the landing page content."""

    # Hero Section
    hero_title = models.CharField(max_length=200, default="Empowering African Startups")
    hero_subtitle = models.TextField(
        default="Join the revolution in startup funding. Connect founders with investors, donors, and partners through innovative crowdfunding and token-based investments."
    )
    hero_background = models.ImageField(
        upload_to="homepage/hero/", blank=True, null=True
    )
    hero_video_url = models.URLField(
        blank=True, null=True, help_text="Optional background video URL"
    )
    hero_cta_primary_text = models.CharField(max_length=50, default="Explore Projects")
    hero_cta_primary_url = models.CharField(max_length=200, default="/projects/")
    hero_cta_secondary_text = models.CharField(max_length=50, default="Start a Project")
    hero_cta_secondary_url = models.CharField(
        max_length=200, default="/projects/create/"
    )

    # Stats Section
    show_stats = models.BooleanField(default=True)
    stat_1_value = models.CharField(max_length=20, default="$2.5M+")
    stat_1_label = models.CharField(max_length=50, default="Total Funded")
    stat_2_value = models.CharField(max_length=20, default="150+")
    stat_2_label = models.CharField(max_length=50, default="Projects Launched")
    stat_3_value = models.CharField(max_length=20, default="5,000+")
    stat_3_label = models.CharField(max_length=50, default="Active Investors")
    stat_4_value = models.CharField(max_length=20, default="12")
    stat_4_label = models.CharField(max_length=50, default="African Countries")

    # How It Works Section
    show_how_it_works = models.BooleanField(default=True)
    how_it_works_title = models.CharField(
        max_length=100, default="How StartUpRipple Works"
    )
    how_it_works_subtitle = models.TextField(
        default="Simple, transparent, and effective. Our platform connects innovative ideas with the resources they need to succeed."
    )

    # Featured Projects Section
    show_featured_projects = models.BooleanField(default=True)
    featured_projects_title = models.CharField(
        max_length=100, default="Featured Projects"
    )
    featured_projects_subtitle = models.TextField(
        default="Discover innovative startups seeking funding"
    )

    # SRT Token Section
    show_srt_section = models.BooleanField(default=True)
    srt_title = models.CharField(max_length=100, default="StartUp Ripple Tokens (SRT)")
    srt_subtitle = models.TextField(
        default="A revolutionary way to invest in Africa's most promising startups"
    )
    srt_description = RichTextField(
        default="SRT tokens allow you to diversify your investment across multiple vetted ventures. Purchase tokens, invest in curated opportunities, and earn returns as startups succeed."
    )
    srt_image = models.ImageField(upload_to="homepage/srt/", blank=True, null=True)
    srt_cta_text = models.CharField(max_length=50, default="Become a Partner")
    srt_cta_url = models.CharField(max_length=200, default="/accounts/signup/")

    # Incubator Section
    show_incubator_section = models.BooleanField(default=True)
    incubator_title = models.CharField(
        max_length=100, default="LaunchPadi Accelerator Program"
    )
    incubator_subtitle = models.TextField(
        default="Africa's premier startup accelerator — turning bold ideas into thriving businesses"
    )
    incubator_description = RichTextField(
        default="Our 12-week intensive program provides mentorship, funding, and resources to help early-stage startups scale rapidly."
    )
    incubator_image = models.ImageField(
        upload_to="homepage/incubator/", blank=True, null=True
    )
    incubator_youtube_url = models.URLField(
        blank=True,
        null=True,
        help_text="YouTube video URL (e.g. https://youtu.be/XXXXX)",
    )
    incubator_stat_1_value = models.CharField(max_length=20, default="5+")
    incubator_stat_1_label = models.CharField(
        max_length=50, default="Cohorts Completed"
    )
    incubator_stat_2_value = models.CharField(max_length=20, default="120+")
    incubator_stat_2_label = models.CharField(
        max_length=50, default="Startups Launched"
    )
    incubator_stat_3_value = models.CharField(max_length=20, default="50+")
    incubator_stat_3_label = models.CharField(max_length=50, default="Expert Mentors")
    incubator_stat_4_value = models.CharField(max_length=20, default="78%")
    incubator_stat_4_label = models.CharField(max_length=50, default="Success Rate")
    incubator_cta_text = models.CharField(max_length=50, default="Apply Now")
    incubator_cta_url = models.CharField(max_length=200, default="/incubator/apply/")

    # Alumni Section
    show_alumni_section = models.BooleanField(default=False)

    # Testimonials Section
    show_testimonials = models.BooleanField(default=True)
    testimonials_title = models.CharField(max_length=100, default="Success Stories")
    testimonials_subtitle = models.TextField(
        default="Hear from founders and investors who've found success on our platform"
    )

    # Partners Section
    show_partners = models.BooleanField(default=True)
    partners_title = models.CharField(
        max_length=100, default="Our Partners & Supporters"
    )

    # CTA Section
    show_cta_section = models.BooleanField(default=True)
    cta_title = models.CharField(max_length=100, default="Ready to Make an Impact?")
    cta_subtitle = models.TextField(
        default="Join thousands of founders and investors building the future of African innovation"
    )
    cta_primary_text = models.CharField(max_length=50, default="Get Started")
    cta_primary_url = models.CharField(max_length=200, default="/accounts/signup/")
    cta_secondary_text = models.CharField(max_length=50, default="Learn More")
    cta_secondary_url = models.CharField(max_length=200, default="/cms/about/")

    # Newsletter Section
    show_newsletter = models.BooleanField(default=True)
    newsletter_title = models.CharField(max_length=100, default="Stay Updated")
    newsletter_subtitle = models.TextField(
        default="Get the latest news on funding opportunities and startup success stories"
    )

    # Meta
    last_updated = models.DateTimeField(auto_now=True)

    @property
    def incubator_youtube_video_id(self):
        url = self.incubator_youtube_url
        if not url:
            return None
        if "youtu.be/" in url:
            return url.split("youtu.be/")[-1].split("?")[0]
        if "v=" in url:
            return url.split("v=")[-1].split("&")[0]
        if "/embed/" in url:
            return url.split("/embed/")[-1].split("?")[0]
        return None

    @property
    def incubator_youtube_embed_url(self):
        video_id = self.incubator_youtube_video_id
        if video_id:
            return f"https://www.youtube.com/embed/{video_id}"
        return None

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def load(cls):
        obj, created = cls.objects.get_or_create(pk=1)
        return obj

    def __str__(self):
        return "Home Page Content"

    class Meta:
        verbose_name = "Home Page"
        verbose_name_plural = "Home Page"


class HowItWorksStep(models.Model):
    """Steps for the How It Works section."""

    homepage = models.ForeignKey(
        HomePage, on_delete=models.CASCADE, related_name="how_it_works_steps"
    )
    icon = models.CharField(
        max_length=50, default="fas fa-lightbulb", help_text="Font Awesome icon class"
    )
    title = models.CharField(max_length=100)
    description = models.TextField()
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order"]

    def __str__(self):
        return self.title


class PartnerLogo(models.Model):
    """Partner/Sponsor logos for the homepage."""

    name = models.CharField(max_length=100)
    logo = models.ImageField(upload_to="homepage/partners/")
    website_url = models.URLField(blank=True, null=True)
    is_active = models.BooleanField(default=True)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order"]

    def __str__(self):
        return self.name


class AcceleratorGalleryImage(models.Model):
    """Gallery images for the LaunchPadi accelerator section on the homepage."""

    homepage = models.ForeignKey(
        HomePage, on_delete=models.CASCADE, related_name="accelerator_gallery"
    )
    image = models.ImageField(upload_to="homepage/accelerator_gallery/")
    caption = models.CharField(max_length=150, blank=True)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order"]

    def __str__(self):
        return self.caption or f"Gallery image #{self.pk}"


class AlumniFounder(models.Model):
    """LaunchPadi alumni for the homepage outcomes section."""

    OUTCOME_TAGS = [
        ("raised", "Raised Funding"),
        ("launched", "Product Launched"),
        ("pivoted", "Pivoted"),
        ("building", "Still Building"),
        ("acquired", "Acquired"),
        ("graduated", "Graduated Program"),
    ]
    name = models.CharField(max_length=100)
    startup_name = models.CharField(max_length=100)
    cohort = models.CharField(
        max_length=50, blank=True, help_text="e.g. Cohort 1, 2024 Batch"
    )
    industry = models.CharField(
        max_length=100, blank=True, help_text="e.g. FinTech, AgriTech"
    )
    photo = models.ImageField(upload_to="alumni/", blank=True, null=True)
    outcome_tag = models.CharField(
        max_length=20, choices=OUTCOME_TAGS, default="graduated"
    )
    outcome = models.CharField(
        max_length=200,
        help_text="One-line honest outcome, e.g. 'Raised ₦2M seed funding'",
    )
    outcome_detail = models.TextField(
        blank=True, help_text="2-3 sentences about the journey and result"
    )
    linkedin_url = models.URLField(blank=True)
    is_active = models.BooleanField(default=True)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order", "-id"]
        verbose_name = "Alumni Founder"
        verbose_name_plural = "Alumni Founders"

    def __str__(self):
        return f"{self.name} — {self.startup_name}"


class NewsletterSubscriber(models.Model):
    """Newsletter subscription model."""

    email = models.EmailField(unique=True)
    subscribed_at = models.DateTimeField(auto_now_add=True)
    is_active = models.BooleanField(default=True)

    def __str__(self):
        return self.email

    class Meta:
        ordering = ["-subscribed_at"]


class LegalPage(models.Model):
    """Model for legal pages like Terms & Conditions, Privacy Policy, etc."""

    PAGE_TYPES = [
        ("terms_of_service", "Terms of Service"),
        ("investor_terms", "Investor Terms"),
        ("privacy_policy", "Privacy Policy"),
        ("cookie_policy", "Cookie Policy"),
        ("refund", "Refund Policy"),
        ("aml", "Anti-Money Laundering Policy"),
    ]

    page_type = models.CharField(max_length=20, choices=PAGE_TYPES, unique=True)
    title = models.CharField(max_length=200)
    subtitle = models.CharField(
        max_length=500, blank=True, help_text="Optional subtitle or brief description"
    )
    content = RichTextField(
        help_text="Main content of the page. Use the editor to format text."
    )
    effective_date = models.DateField(
        null=True,
        blank=True,
        help_text="When this version of the document becomes effective",
    )
    version = models.CharField(
        max_length=20, default="1.0", help_text="Version number of this document"
    )
    is_published = models.BooleanField(
        default=True, help_text="Only published pages are visible to users"
    )
    show_table_of_contents = models.BooleanField(
        default=True, help_text="Auto-generate table of contents from headings"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Legal Page"
        verbose_name_plural = "Legal Pages"
        ordering = ["page_type"]

    def __str__(self):
        return self.get_page_type_display()

    @classmethod
    def get_page(cls, page_type):
        """Get a published legal page by type."""
        try:
            return cls.objects.get(page_type=page_type, is_published=True)
        except cls.DoesNotExist:
            return None

    def get_absolute_url(self):
        from django.urls import reverse

        return reverse("cms:legal_page", kwargs={"page_type": self.page_type})


class ContactPage(models.Model):
    """CMS model for the Contact page content."""

    # Hero Section
    hero_title = models.CharField(max_length=200, default="Get in Touch")
    hero_subtitle = models.TextField(
        default="Have questions about StartUpRipple? We'd love to hear from you. Send us a message and we'll respond as soon as possible."
    )

    # Contact Info
    email = models.EmailField(default="hello@startupripple.com")
    phone = models.CharField(max_length=50, default="+234 (0) 800 000 0000")
    location = models.CharField(max_length=200, default="Lagos, Nigeria")

    # Additional Contact Info (optional)
    whatsapp = models.CharField(max_length=50, blank=True, help_text="WhatsApp number")
    address_line_1 = models.CharField(max_length=200, blank=True)
    address_line_2 = models.CharField(max_length=200, blank=True)

    # Form Section
    form_title = models.CharField(max_length=100, default="Send us a Message")

    # Office Hours
    office_hours = models.CharField(
        max_length=200, blank=True, default="Mon - Fri: 9:00 AM - 5:00 PM WAT"
    )

    # Map Settings
    show_map = models.BooleanField(default=True)
    map_embed_code = models.TextField(
        blank=True, help_text="Google Maps embed code (iframe)"
    )

    # Meta
    last_updated = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def load(cls):
        obj, created = cls.objects.get_or_create(pk=1)
        return obj

    def __str__(self):
        return "Contact Page Content"

    class Meta:
        verbose_name = "Contact Page"
        verbose_name_plural = "Contact Page"


class ContactFAQ(models.Model):
    """FAQ items for the Contact page."""

    contact_page = models.ForeignKey(
        ContactPage, on_delete=models.CASCADE, related_name="faqs"
    )
    question = models.CharField(max_length=300)
    answer = models.TextField()
    order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["order"]
        verbose_name = "Contact FAQ"
        verbose_name_plural = "Contact FAQs"

    def __str__(self):
        return self.question[:50]
