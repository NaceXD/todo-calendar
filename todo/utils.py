from datetime import date, timedelta
from calendar import monthrange
import holidays
from django.contrib.auth.models import User
from .models import Task, RecurringEvent
import calendar


def calculate_orthodox_easter(year):
    a = year % 4
    b = year % 7
    c = year % 19
    d = (19 * c + 15) % 30
    e = (2 * a + 4 * b - d + 34) % 7
    month = (d + e + 114) // 31
    day = ((d + e + 114) % 31) + 1
    julian = date(year, month, day)
    return julian + timedelta(days=13)


def get_movable_feasts(year):
    try:
        pascha = calculate_orthodox_easter(year)
        return {
            'pascha': (pascha, 'Пасха'),
            'palm_sunday': (pascha - timedelta(days=7), 'Вербное воскресение'),
            'ascension': (pascha + timedelta(days=39), 'Вознесение'),
            'pentecost': (pascha + timedelta(days=49), 'Троица'),
            'whit_monday': (pascha + timedelta(days=50), 'Духов день'),
            'radonitsa': (pascha + timedelta(days=9), 'Радоница'),
        }
    except Exception as e:
        print(f"Ошибка при расчёте праздников: {e}")
        return {}


def get_all_holidays_for_year(year):
    events = []

    movable = get_movable_feasts(year)
    for key, (d, name) in movable.items():
        events.append((d, name, 'religious'))

    ru_holidays = holidays.Russia(years=year)
    for d, name in ru_holidays.items():
        if d.year == year:
            events.append((d, name, 'official'))

    events.sort(key=lambda x: x[0])
    return events


def get_official_holidays(year):
    ru_holidays = holidays.Russia(years=year)
    return {d: name for d, name in ru_holidays.items()}


def get_lunar_phase(day):
    reference = date(2024, 4, 8)
    days = (day - reference).days
    phase = days % 29.5
    if phase < 7.4:
        return 'Новолуние'
    elif phase < 14.8:
        return 'Растущая Луна'
    elif phase < 22.1:
        return 'Полнолуние'
    else:
        return 'Убывающая Луна'


def get_lunar_advice(phase):
    advice_map = {
        'Новолуние': '🌑 Идеально для новых начинаний.',
        'Растущая Луна': '🌒 Подходит для роста и развития.',
        'Полнолуние': '🌕 Время завершать и анализировать.',
        'Убывающая Луна': '🌘 Подходит для уборки и отказа от привычек.',
    }
    return advice_map.get(phase, '')


def get_holiday_advice(holiday_name):
    advice_map = {
        'Новый Год': '✨ Начните год с новых целей и планов!',
        'Рождество Христово': '🕯️ Время семьи, тепла и духовного покоя.',
        'Пасха': '🎉 Воспользуйтесь энергией обновления — начните важное дело!',
        'День Победы': '🎖️ Почтим память героев. Сегодня хорошее время для подвига — даже маленького.',
        'День России': '🇷🇺 Гордитесь достижениями — и стройте новые цели!',
        'День защитника Отечества': '🛡️ Время решительных действий!',
        'Международный женский день': '🌸 Вдохновляйтесь красотой и заботой.',
        'Радоница': '🕯️ День поминовения усопших — время тишины и светлой памяти.',
        'Вербное воскресение': '🪵 Подготовьтесь к Пасхе — очистите сердце и дом.',
        'Троица': '🕊️ Время благодарности и единения с природой.',
    }
    return advice_map.get(holiday_name, '')


def get_day_info(target_date, user, task_by_date=None, recurring_events=None):
    is_weekend = target_date.weekday() >= 5
    lunar_phase = get_lunar_phase(target_date)
    holidays_list = []
    advice_list = []

    if recurring_events and (target_date.month, target_date.day) in recurring_events:
        event = recurring_events[(target_date.month, target_date.day)]
        holidays_list.append({
            'name': event.title,
            'type': 'user',
            'class': 'badge-user',
            'icon': '🎉'
        })
        advice = get_holiday_advice(event.title)
        if advice:
            advice_list.append({'text': advice, 'type': 'holiday', 'source': event.title})

    movable = get_movable_feasts(target_date.year)
    for d, name in movable.values():
        if d == target_date:
            holidays_list.append({
                'name': name,
                'type': 'religious',
                'class': 'badge-religious',
                'icon': '🕯️'
            })
            advice = get_holiday_advice(name)
            if advice:
                advice_list.append({'text': advice, 'type': 'holiday', 'source': name})

    official = get_official_holidays(target_date.year)
    if target_date in official:
        holidays_list.append({
            'name': official[target_date],
            'type': 'official',
            'class': 'badge-official',
            'icon': '🎊'
        })
        advice = get_holiday_advice(official[target_date])
        if advice:
            advice_list.append({'text': advice, 'type': 'holiday', 'source': official[target_date]})

    lunar_advice = get_lunar_advice(lunar_phase)
    if lunar_advice:
        advice_list.append({'text': lunar_advice, 'type': 'lunar', 'source': lunar_phase})

    if is_weekend:
        weekend_tip = "⛱️ Отдыхайте мудро: планируйте, восстанавливайтесь, вдохновляйтесь."
        advice_list.append({'text': weekend_tip, 'type': 'weekend', 'source': 'Выходной'})

    tasks = task_by_date.get(target_date, []) if task_by_date else []
    task_count = len(tasks)

    if task_count == 0:
        advice_list.append({
            'text': '✨ Нет задач — день для отдыха или новых идей.',
            'type': 'task',
            'source': 'Задачи'
        })
    elif task_count <= 2:
        advice_list.append({
            'text': f'✅ {task_count} задачи — комфортная нагрузка.',
            'type': 'task',
            'source': 'Задачи'
        })
    elif task_count <= 5:
        advice_list.append({
            'text': f'⚠️ {task_count} задач — расставьте приоритеты.',
            'type': 'task',
            'source': 'Задачи'
        })
    else:
        advice_list.append({
            'text': f'🔥 {task_count} задач! Рассмотрите делегирование.',
            'type': 'task',
            'source': 'Задачи'
        })

    return {
        'date': target_date,
        'is_weekend': is_weekend,
        'holidays': holidays_list,
        'lunar_phase': lunar_phase,
        'tasks_count': task_count,
        'tasks': tasks,
        'has_holiday': len(holidays_list) > 0,
        'advice_list': advice_list,
    }


def get_calendar_data(year, month, user=None):
    if month < 1 or month > 12:
        month = date.today().month
        year = date.today().year

    month_names = {
        1: 'Январь', 2: 'Февраль', 3: 'Март', 4: 'Апрель',
        5: 'Май', 6: 'Июнь', 7: 'Июль', 8: 'Август',
        9: 'Сентябрь', 10: 'Октябрь', 11: 'Ноябрь', 12: 'Декабрь'
    }
    month_name = month_names.get(month, 'Неизвестно')

    week_days = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

    today = date.today()

    ru_holidays = holidays.Russia(years=year)
    holidays_set = {d for d in ru_holidays.keys() if isinstance(d, date) and d.year == year}

    movable_feasts = get_movable_feasts(year)
    orthodox_set = {d for d, _ in movable_feasts.values()}

    recurring_events = RecurringEvent.objects.filter(
        user=user,
        is_active=True,
        month=month
    ) if user else []
    recurring_days = {(ev.day, ev.month) for ev in recurring_events}

    tasks = Task.objects.filter(
        user=user,
        start_date__year=year,
        start_date__month=month
    ).select_related('category') if user else []

    task_days = {task.start_date.date().day for task in tasks if task.start_date}

    cal = calendar.Calendar(firstweekday=0)
    month_days = cal.monthdays2calendar(year, month)

    calendar_data = []
    for week in month_days:
        week_data = []
        for day, weekday in week:
            current_date = date(year, month, day) if day != 0 else None
            day_obj = None

            if current_date:
                holiday_icons = []
                if current_date in holidays_set:
                    holiday_icons.append('🎊')
                if current_date in orthodox_set:
                    holiday_icons.append('🕯️')
                if (day, month) in recurring_days:
                    holiday_icons.append('🎉')

                day_obj = {
                    'day': current_date,
                    'is_today': current_date == today,
                    'is_weekend': weekday >= 5,
                    'is_holiday': bool(holiday_icons),
                    'has_tasks': day in task_days,
                    'holiday_icons': holiday_icons,
                }
            week_data.append(day_obj)
        calendar_data.append(week_data)

    return {
        'year': year,
        'month': month,
        'month_name': month_name,
        'week_days': week_days,
        'calendar': calendar_data,
        'tasks': tasks,
        'today': today,
    }
