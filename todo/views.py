from django.shortcuts import render, get_object_or_404
from django.contrib.auth.mixins import LoginRequiredMixin
from django.http import JsonResponse
from django.utils import timezone
from django.views import View
from django.views.generic import ListView
from django.contrib.auth.decorators import login_required
from django.utils.decorators import method_decorator
from datetime import date, timedelta, datetime
import calendar
import json
from holidays import Russia
from dal import autocomplete
from .models import Task, Category, RecurringEvent
from .utils import get_day_info, get_movable_feasts
from django.utils.timezone import make_aware
from django.utils.dateparse import parse_datetime


class CalendarView(LoginRequiredMixin, ListView):
    model = Task
    template_name = 'todo/calendar.html'
    context_object_name = 'tasks'

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        today = date.today()
        year = int(self.request.GET.get('year', today.year))
        month = int(self.request.GET.get('month', today.month))

        if month < 1 or month > 12:
            month = today.month
            year = today.year

        month_names = {
            1: 'Январь', 2: 'Февраль', 3: 'Март', 4: 'Апрель',
            5: 'Май', 6: 'Июнь', 7: 'Июль', 8: 'Август',
            9: 'Сентябрь', 10: 'Октябрь', 11: 'Ноябрь', 12: 'Декабрь'
        }
        month_name = month_names[month]

        month_names_genitive = {
            1: 'Января', 2: 'Февраля', 3: 'Марта', 4: 'Апреля',
            5: 'Мая', 6: 'Июня', 7: 'Июля', 8: 'Августа',
            9: 'Сентября', 10: 'Октября', 11: 'Ноября', 12: 'Декабря'
        }
        month_name = month_names_genitive[month]

        months_list = [
            {'num': i, 'name': name}
            for i, name in {
                1: 'Январь', 2: 'Февраль', 3: 'Март', 4: 'Апрель',
                5: 'Май', 6: 'Июнь', 7: 'Июль', 8: 'Август',
                9: 'Сентябрь', 10: 'Октябрь', 11: 'Ноябрь', 12: 'Декабрь'
            }.items()
        ]

        cal = calendar.Calendar(firstweekday=0)
        month_days = cal.monthdays2calendar(year, month)

        tasks = Task.objects.filter(
            user=self.request.user,
            start_date__year=year,
            start_date__month=month
        ).select_related('category')

        task_days = {task.start_date.date().day for task in tasks}

        ru_holidays = Russia(years=year)
        holidays_set = set()
        for date_key in ru_holidays.keys():
            if isinstance(date_key, str):
                try:
                    date_obj = date.fromisoformat(date_key)
                except ValueError:
                    continue
            elif isinstance(date_key, date):
                date_obj = date_key
            else:
                continue

            if date_obj.month == month:
                holidays_set.add(date_obj)

        movable_feasts = get_movable_feasts(year)
        orthodox_set = {
            date_obj for date_obj, name in movable_feasts.values()
            if date_obj.month == month
        }

        recurring_events = RecurringEvent.objects.filter(
            user=self.request.user,
            is_active=True,
            month=month
        )
        recurring_days = {(ev.day, ev.month) for ev in recurring_events}
        all_holidays = {}
        for d in holidays_set:
            all_holidays.setdefault(d.day, []).append('🎊')
        for d in orthodox_set:
            all_holidays.setdefault(d.day, []).append('🕯️')
        for ev in recurring_events:
            all_holidays.setdefault(ev.day, []).append('🎉')

        calendar_data = []
        for week in month_days:
            week_data = []
            for day, weekday in week:
                current_date = date(year, month, day) if day != 0 else None
                day_obj = {
                    'day': current_date,
                    'weekday': weekday,
                    'is_today': current_date == today if current_date else False,
                    'is_weekend': weekday >= 5 if current_date else False,
                    'is_holiday': (
                            current_date in holidays_set or current_date in orthodox_set) if current_date else False,
                    'has_recurring': (day, month) in recurring_days if day != 0 else False,
                    'has_tasks': day in task_days if day != 0 else False,
                    'holiday_icons': all_holidays.get(day, []) if day != 0 else [],
                }
                week_data.append(day_obj)
            calendar_data.append(week_data)

        prev_month = f'?year={year - 1}&month=12' if month == 1 else f'?year={year}&month={month - 1}'
        next_month = f'?year={year + 1}&month=1' if month == 12 else f'?year={year}&month={month + 1}'

        context.update({
            'calendar': calendar_data,
            'year': year,
            'month': month,
            'month_name': month_name,
            'week_days': ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
            'today': today,
            'prev_month': prev_month,
            'next_month': next_month,
            'year_range': list(range(year - 10, year + 11)),
            'months_list': months_list,
        })

        return context


@method_decorator(login_required, name='dispatch')
class DayInfoView(View):
    def get(self, request, date_str):
        try:
            target_date = datetime.strptime(date_str, '%Y-%m-%d').date()
        except ValueError:
            return JsonResponse({'error': 'Invalid date format'}, status=400)

        tasks = Task.objects.filter(
            user=request.user,
            start_date__date=target_date
        ).select_related('category')

        task_data = []
        for task in tasks:
            task_data.append({
                'id': task.id,
                'title': task.title,
                'description': task.description or '',
                'priority': task.get_priority_display(),
                'status': task.get_status_display(),
                'category_name': task.category.name if task.category else None,
                'start_date': task.start_date.isoformat() if task.start_date else None,
                'end_date': task.end_date.isoformat() if task.end_date else None,
            })

        recurring_events = RecurringEvent.objects.filter(
            user=request.user,
            is_active=True,
            day=target_date.day,
            month=target_date.month
        )

        event_data = []
        for ev in recurring_events:
            event_data.append({
                'id': ev.id,
                'title': ev.title,
                'description': ev.description or '',
                'event_type': ev.event_type,
                'day': ev.day,
                'month': ev.month,
                'category_name': ev.category.name if ev.category else None,
            })

        day_info = get_day_info(
            target_date=target_date,
            user=request.user,
            task_by_date={target_date: task_data},
            recurring_events={}
        )

        safe_info = {
            k: v for k, v in day_info.items()
            if k != 'date'
        }
        safe_info['recurring_events'] = event_data

        return JsonResponse(safe_info)


@login_required
def dashboard(request):
    today = date.today()
    week_start = today - timedelta(days=today.weekday())
    week_end = week_start + timedelta(days=6)

    day_info = get_day_info(
        target_date=today,
        user=request.user,
        task_by_date=None,
        recurring_events=None
    )

    today_tasks = Task.objects.filter(
        user=request.user,
        start_date__date=today
    ).select_related('category').order_by('start_date')

    task_by_date = {today: list(today_tasks)}
    day_info = get_day_info(
        target_date=today,
        user=request.user,
        task_by_date=task_by_date,
        recurring_events=None
    )

    upcoming_tasks = Task.objects.filter(
        user=request.user,
        start_date__date__gte=today,
        start_date__date__lte=week_end
    ).exclude(
        start_date__date=today
    ).select_related('category').order_by('start_date')

    categories = Category.objects.filter(user=request.user, is_closed=False)
    category_progress = []
    for cat in categories:
        total = cat.tasks.filter(start_date__date__gte=week_start, start_date__date__lte=week_end).count()
        completed = cat.tasks.filter(
            start_date__date__gte=week_start,
            start_date__date__lte=week_end,
            status='completed'
        ).count()
        ratio = (completed / total * 100) if total else 0
        category_progress.append({
            'category': cat,
            'week': {
                'total': total,
                'completed': completed,
                'completed_ratio': int(ratio)
            }
        })

    ru_holidays = Russia(years=today.year)
    movable_feasts = get_movable_feasts(today.year)

    upcoming_holidays = []

    for dt, name in ru_holidays.items():
        if today <= dt <= today + timedelta(days=30):
            upcoming_holidays.append({
                'title': name,
                'date': dt,
                'is_user': False,
                'days_left': (dt - today).days,
                'icon': '🎉',
                'event_type': 'Государственный'
            })

    for dt, name in movable_feasts.values():
        if today <= dt <= today + timedelta(days=30):
            upcoming_holidays.append({
                'title': name,
                'date': dt,
                'is_user': False,
                'days_left': (dt - today).days,
                'icon': '🕯️',
                'event_type': 'Православный'
            })

    user_events = RecurringEvent.objects.filter(user=request.user)
    for event in user_events:
        event_date = date(today.year, event.month, event.day)
        if event_date < today:
            event_date = date(today.year + 1, event.month, event.day)
        if today <= event_date <= today + timedelta(days=30):
            upcoming_holidays.append({
                'title': event.title,
                'date': event_date,
                'is_user': True,
                'days_left': (event_date - today).days,
                'id': event.id,
                'icon': '🎊',
                'event_type': event.event_type or 'Праздник'
            })

    upcoming_holidays.sort(key=lambda x: x['date'])

    context = {
        'today_info': day_info,
        'today_tasks': today_tasks,
        'upcoming_tasks': upcoming_tasks,
        'category_progress': category_progress,
        'upcoming_holidays': upcoming_holidays,
        'categories': categories,
    }
    return render(request, 'todo/dashboard.html', context)


class RecurringEventCreateApiView(LoginRequiredMixin, View):
    def post(self, request):
        try:
            data = json.loads(request.body)
            title = data.get('title', '').strip()
            description = data.get('description', '').strip()
            event_type = data.get('event_type', '').strip()
            day = data.get('day')
            month = data.get('month')

            if not title:
                return JsonResponse({'status': 'error', 'message': 'Требуется название'}, status=400)
            if not event_type:
                return JsonResponse({'status': 'error', 'message': 'Требуется тип праздника'}, status=400)
            if not isinstance(day, int) or day < 1 or day > 31:
                return JsonResponse({'status': 'error', 'message': 'Некорректный день'}, status=400)
            if not isinstance(month, int) or month < 1 or month > 12:
                return JsonResponse({'status': 'error', 'message': 'Некорректный месяц'}, status=400)

            event = RecurringEvent.objects.create(
                user=request.user,
                title=title,
                description=description,
                event_type=event_type,
                day=day,
                month=month
            )

            return JsonResponse({'status': 'ok', 'id': event.id, 'message': 'Праздник создан'})
        except Exception as e:
            return JsonResponse({'status': 'error', 'message': str(e)}, status=400)


@login_required
def get_event_api(request, event_id):
    event = get_object_or_404(RecurringEvent, id=event_id, user=request.user)
    return JsonResponse({
        'id': event.id,
        'title': event.title,
        'description': event.description,
        'event_type': event.event_type,
        'day': event.day,
        'month': event.month,
    }, safe=False)


@login_required
def update_event_api(request):
    if request.method == 'POST':
        try:
            data = json.loads(request.body)
            event_id = data.get('id')
            if not event_id:
                return JsonResponse({'status': 'error', 'message': 'ID не указан'}, status=400)

            event = get_object_or_404(RecurringEvent, id=event_id, user=request.user)
            event.title = data.get('title', event.title)
            event.description = data.get('description', event.description)
            event.event_type = data.get('event_type', event.event_type)
            event.day = data.get('day', event.day)
            event.month = data.get('month', event.month)
            event.save()
            return JsonResponse({'status': 'ok', 'message': 'Праздник обновлён'})
        except Exception as e:
            return JsonResponse({'status': 'error', 'message': str(e)}, status=400)
    return JsonResponse({'status': 'error'}, status=400)


@login_required
def delete_event_api(request):
    if request.method == 'POST':
        try:
            data = json.loads(request.body)
            event_id = data.get('id')
            if not event_id:
                return JsonResponse({'status': 'error', 'message': 'ID не указан'}, status=400)

            event = get_object_or_404(RecurringEvent, id=event_id, user=request.user)
            event.delete()
            return JsonResponse({'status': 'ok', 'message': 'Праздник удалён'})
        except Exception as e:
            return JsonResponse({'status': 'error', 'message': str(e)}, status=400)
    return JsonResponse({'status': 'error', 'message': 'Invalid method'}, status=405)


class CategoryAutocomplete(LoginRequiredMixin, autocomplete.Select2QuerySetView):

    def get_queryset(self):
        if not self.request.user.is_authenticated:
            return Category.objects.none()

        qs = Category.objects.filter(user=self.request.user)

        if self.q:
            qs = qs.filter(name__icontains=self.q)

        return qs.order_by('name')

    def get_result_label(self, item):
        return item.name

    def get_selected_result_label(self, item):
        return item.name

    def has_add_permission(self, request):
        return False


class EventTypeAutocomplete(LoginRequiredMixin, autocomplete.Select2ListView):
    def get_list(self):
        user_events = RecurringEvent.objects.filter(user=self.request.user)
        db_types = list(user_events.values_list('event_type', flat=True).distinct())

        popular_types = [
            'День рождения', 'Свадьба', 'Годовщина', 'Юбилей', 'Праздник',
            'Корпоратив', 'Выпускной', 'Крестины', 'Поминки', 'Отпуск',
        ]

        q = self.q.lower() if self.q else None
        results = []

        if q:
            for t in popular_types:
                if q in t.lower() and t not in results:
                    results.append(t)

        for t in db_types:
            if t not in results and (not q or q in t.lower()):
                results.append(t)

        if not results and not q:
            results = popular_types[:5]

        return results

    def create(self, text):
        return text


@method_decorator(login_required, name='dispatch')
class TaskCreateAjaxView(View):
    def post(self, request):
        try:
            data = json.loads(request.body)
            user = request.user

            category = None
            if data.get('category_id'):
                try:
                    category = Category.objects.get(id=data['category_id'], user=user)
                    if category.is_closed:
                        category.is_closed = False
                        category.closed_at = None
                        category.save()
                except Category.DoesNotExist:
                    return JsonResponse({'status': 'error', 'message': 'Категория не найдена'}, status=400)
            elif data.get('category_name'):
                name = data['category_name'].strip()
                category, created = Category.objects.get_or_create(
                    name=name,
                    user=user,
                    defaults={'is_closed': False}
                )
                if not created and category.is_closed:
                    category.is_closed = False
                    category.closed_at = None
                    category.save()

            task = Task.objects.create(
                user=user,
                title=data.get('title', '').strip(),
                description=data.get('description', ''),
                category=category,
                priority=data.get('priority', 'medium'),
                start_date=make_aware(datetime.fromisoformat(data['start_date'])),
                end_date=make_aware(datetime.fromisoformat(data['end_date'])) if data.get('end_date') else None,
                status=data.get('status', 'pending')
            )

            return JsonResponse({
                'status': 'success',
                'id': task.id,
                'title': task.title,
                'priority': task.priority,
                'get_priority_display': task.get_priority_display(),
                'category_name': category.name if category else 'Без категории'
            })
        except Exception as e:
            return JsonResponse({'status': 'error', 'message': str(e)}, status=400)


@method_decorator(login_required, name='dispatch')
class TaskUpdateAjaxView(View):
    def post(self, request, pk):
        task = get_object_or_404(Task, id=pk, user=request.user)
        try:
            data = json.loads(request.body)

            category = task.category
            category_updated = False

            if data.get('category_id'):
                try:
                    new_category = Category.objects.get(id=data['category_id'], user=request.user)
                    if new_category != category:
                        category = new_category
                        category_updated = True
                except Category.DoesNotExist:
                    return JsonResponse({'status': 'error', 'message': 'Категория не найдена'}, status=400)

            elif data.get('category_name'):
                name = data['category_name'].strip()
                if not name:
                    return JsonResponse({'status': 'error', 'message': 'Имя категории не может быть пустым'},
                                        status=400)

                new_category, created = Category.objects.get_or_create(
                    name=name,
                    user=request.user,
                    defaults={'is_closed': False}
                )
                if not created:
                    if new_category.is_closed:
                        new_category.is_closed = False
                        new_category.closed_at = None
                        new_category.save()
                        category_updated = True
                if new_category != category:
                    category = new_category
                    category_updated = True

            title = data.get('title', '').strip()
            if not title:
                return JsonResponse({'status': 'error', 'message': 'Название задачи не может быть пустым'}, status=400)

            task.title = title
            task.priority = data.get('priority', task.priority)
            task.status = data.get('status', task.status)
            task.description = data.get('description', task.description)
            task.category = category

            if data.get('start_date'):
                start_dt = parse_datetime(data['start_date'])
                if start_dt:
                    if timezone.is_aware(start_dt):
                        task.start_date = start_dt
                    else:
                        task.start_date = timezone.make_aware(start_dt)
                else:
                    return JsonResponse({'status': 'error', 'message': 'Некорректная дата начала'}, status=400)

            if 'end_date' in data:
                if data['end_date']:
                    end_dt = parse_datetime(data['end_date'])
                    if end_dt:
                        if timezone.is_aware(end_dt):
                            task.end_date = end_dt
                        else:
                            task.end_date = timezone.make_aware(end_dt)
                    else:
                        return JsonResponse({'status': 'error', 'message': 'Некорректная дата окончания'}, status=400)
                else:
                    task.end_date = None

            task.save()

            return JsonResponse({
                'status': 'success',
                'message': 'Задача успешно обновлена',
                'task': {
                    'id': task.id,
                    'title': task.title,
                    'priority': task.priority,
                    'get_priority_display': task.get_priority_display(),
                    'status': task.status,
                    'get_status_display': task.get_status_display(),
                    'description': task.description,
                    'start_date': task.start_date.isoformat() if task.start_date else None,
                    'end_date': task.end_date.isoformat() if task.end_date else None,
                    'category_id': category.id if category else None,
                    'category_name': category.name if category else 'Без категории',
                    'category_updated': category_updated,
                }
            })

        except json.JSONDecodeError:
            return JsonResponse({'status': 'error', 'message': 'Некорректные данные JSON'}, status=400)
        except Exception as e:
            return JsonResponse({'status': 'error', 'message': f'Ошибка при обновлении задачи: {str(e)}'}, status=400)


@method_decorator(login_required, name='dispatch')
class TaskDeleteAjaxView(View):
    def post(self, request, pk):
        task = get_object_or_404(Task, id=pk, user=request.user)
        task.delete()
        return JsonResponse({'status': 'success'})


@method_decorator(login_required, name='dispatch')
class TaskDetailApiView(View):
    def get(self, request, pk):
        try:
            task = Task.objects.get(id=pk, user=request.user)
            return JsonResponse({
                'status': 'success',
                'task': {
                    'id': task.id,
                    'title': task.title,
                    'description': task.description or '',
                    'priority': task.priority,
                    'status': task.status,
                    'category_id': task.category.id if task.category else None,
                    'category_name': task.category.name if task.category else '',
                    'start_date': task.start_date.isoformat() if task.start_date else None,
                    'end_date': task.end_date.isoformat() if task.end_date else None,
                }
            })
        except Task.DoesNotExist:
            return JsonResponse({'status': 'error', 'message': 'Задача не найдена'}, status=404)
