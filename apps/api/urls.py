from django.urls import path

from . import views

app_name = 'api'

urlpatterns = [
    path('session/', views.session, name='session'),
    path('home/', views.home, name='home'),
    path('projects/', views.project_list, name='project_list'),
    path('projects/<slug:slug>/', views.project_detail, name='project_detail'),
    path('about/', views.about, name='about'),
    path('newsletter/', views.newsletter_subscribe, name='newsletter'),
]
