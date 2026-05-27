from django.test import TestCase, Client
from django.urls import reverse
from django.contrib.auth.models import User
from datetime import date, timedelta, datetime
from .models import Category, Task, RecurringEvent
from .utils import get_movable_feasts


class TodoModelsTest(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username='testuser', password='testpass')
        self.category = Category.objects.create(user=self.user, name='Работа')

    def test_category_str(self):
        self.assertEqual(str(self.category), 'Работа (testuser)')

    def test_category_save_closed(self):
        self.category.is_closed = True
        self.category.save()
        self.assertIsNotNone(self.category.closed_at)

    def test_category_save_not_closed(self):
        self.category.is_closed = True
        self.category.save()
        self.category.is_closed = False
        self.category.save()
        self.assertIsNone(self.category.closed_at)

    def test_task_str(self):
        task = Task.objects.create(user=self.user, title='Тест', status='pending')
        self.assertEqual(str(task), 'Тест (Ожидает)')

    def test_task_get_priority_badge_color(self):
        task = Task.objects.create(user=self.user, title='Тест', priority='high')
        self.assertEqual(task.get_priority_badge_color(), 'danger')

    def test_task_save_status_change(self):
        now = datetime.now()
        task = Task.objects.create(
            user=self.user,
            title='Тест',
            status='pending',
            start_date=now
        )
        self.assertEqual(task.status, 'in_progress')

    def test_recurring_event_str(self):
        event = RecurringEvent.objects.create(
            user=self.user,
            title='ДР',
            day=1,
            month=1
        )
        self.assertEqual(str(event), 'ДР (1.1)')

    def test_recurring_event_get_date_in_year(self):
        event = RecurringEvent.objects.create(
            user=self.user,
            title='ДР',
            day=29,
            month=2
        )
        d = event.get_date_in_year(2024)
        self.assertEqual(d, date(2024, 2, 29))
        d = event.get_date_in_year(2025)
        self.assertEqual(d, date(2025, 2, 28))


class TodoViewsTest(TestCase):
    def setUp(self):
        self.client = Client()
        self.user = User.objects.create_user(username='testuser', password='testpass')
        self.category = Category.objects.create(user=self.user, name='Работа')
        self.task = Task.objects.create(
            user=self.user,
            title='Тест',
            start_date=datetime(2024, 5, 1, 10, 0)
        )
        self.event = RecurringEvent.objects.create(
            user=self.user,
            title='ДР',
            day=1,
            month=5
        )

    def test_calendar_view(self):
        self.client.login(username='testuser', password='testpass')
        response = self.client.get(reverse('todo:calendar'))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Календарь задач')

    def test_dashboard_view(self):
        self.client.login(username='testuser', password='testpass')
        response = self.client.get(reverse('todo:dashboard'))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Личный кабинет')

    def test_day_info_view(self):
        self.client.login(username='testuser', password='testpass')
        response = self.client.get(reverse('todo:api_day_info', args=['2024-05-01']))
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertIn('tasks', data)
        self.assertIn('holidays', data)

    def test_task_create_ajax(self):
        self.client.login(username='testuser', password='testpass')
        data = {
            'title': 'Новая задача',
            'start_date': '2024-05-02T10:00',
            'priority': 'medium',
            'status': 'pending'
        }
        response = self.client.post(
            reverse('todo:task_create_ajax'),
            data,
            content_type='application/json'
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(Task.objects.count(), 2)

    def test_task_update_ajax(self):
        self.client.login(username='testuser', password='testpass')
        data = {
            'title': 'Обновлённая задача',
            'status': 'completed'
        }
        response = self.client.post(
            reverse('todo:task_update_ajax', args=[self.task.pk]),
            data,
            content_type='application/json'
        )
        self.assertEqual(response.status_code, 200)
        self.task.refresh_from_db()
        self.assertEqual(self.task.title, 'Обновлённая задача')
        self.assertEqual(self.task.status, 'completed')

    def test_task_delete_ajax(self):
        self.client.login(username='testuser', password='testpass')
        response = self.client.post(
            reverse('todo:task_delete_ajax', args=[self.task.pk])
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(Task.objects.count(), 0)

    def test_event_create_api(self):
        self.client.login(username='testuser', password='testpass')
        data = {
            'title': 'Новый праздник',
            'event_type': 'Тест',
            'day': 10,
            'month': 5
        }
        response = self.client.post(
            reverse('todo:api_event_create'),
            data,
            content_type='application/json'
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(RecurringEvent.objects.count(), 2)

    def test_get_event_api(self):
        self.client.login(username='testuser', password='testpass')
        response = self.client.get(
            reverse('todo:api_get_event', args=[self.event.pk])
        )
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data['title'], 'ДР')

    def test_update_event_api(self):
        self.client.login(username='testuser', password='testpass')
        data = {
            'id': self.event.pk,
            'title': 'Обновлённый ДР',
            'event_type': 'Обновлённый тип'
        }
        response = self.client.post(
            reverse('todo:api_update_event'),
            data,
            content_type='application/json'
        )
        self.assertEqual(response.status_code, 200)
        self.event.refresh_from_db()
        self.assertEqual(self.event.title, 'Обновлённый ДР')

    def test_delete_event_api(self):
        self.client.login(username='testuser', password='testpass')
        data = {'id': self.event.pk}
        response = self.client.post(
            reverse('todo:api_delete_event'),
            data,
            content_type='application/json'
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(RecurringEvent.objects.count(), 0)


class TodoUtilsTest(TestCase):
    def test_calculate_orthodox_easter(self):
        # Пасха 2024 — 5 мая
        easter = get_movable_feasts(2024)['pascha'][0]
        self.assertEqual(easter, date(2024, 5, 5))

    def test_get_movable_feasts(self):
        feasts = get_movable_feasts(2024)
        self.assertIn('pascha', feasts)
        self.assertIn('radonitsa', feasts)

    def test_get_lunar_phase(self):
        from .utils import get_lunar_phase
        # 8 апреля 2024 — новолуние
        phase = get_lunar_phase(date(2024, 4, 8))
        self.assertEqual(phase, 'Новолуние')

    def test_get_day_info(self):
        from .utils import get_day_info
        target_date = date(2024, 5, 1)
        user = User.objects.create_user(username='dayuser', password='pass')
        info = get_day_info(target_date, user)
        self.assertEqual(info['date'], target_date)
        self.assertIn('advice_list', info)
