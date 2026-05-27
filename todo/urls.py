from django.urls import path
from . import views

app_name = 'todo'

urlpatterns = [
    # Основные страницы
    path('calendar/', views.CalendarView.as_view(), name='calendar'),
    path('dashboard/', views.dashboard, name='dashboard'),
    # AJAX API
    path('api/tasks/create/', views.TaskCreateAjaxView.as_view(), name='task_create_ajax'),
    path('api/tasks/<int:pk>/update/', views.TaskUpdateAjaxView.as_view(), name='task_update_ajax'),
    path('api/tasks/<int:pk>/delete/', views.TaskDeleteAjaxView.as_view(), name='task_delete_ajax'),
    path('api/tasks/<int:pk>/', views.TaskDetailApiView.as_view(), name='task_detail_api'),
    # Повторяющиеся события
    path('api/day-info/<str:date_str>/', views.DayInfoView.as_view(), name='api_day_info'),
    path('api/event/<int:event_id>/', views.get_event_api, name='api_get_event'),
    path('api/events/update/', views.update_event_api, name='api_update_event'),
    path('api/events/delete/', views.delete_event_api, name='api_delete_event'),
    path('api/event/create/', views.RecurringEventCreateApiView.as_view(), name='api_event_create'),
    # Автодополнение
    path('autocomplete/category/', views.CategoryAutocomplete.as_view(), name='category-autocomplete'),
    path('autocomplete/event-type/', views.EventTypeAutocomplete.as_view(), name='event_type_autocomplete'),
]
