from django.db import models
from django.utils import timezone
from django.urls import reverse
from datetime import date
from django.contrib.auth.models import User


class Category(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    name = models.CharField('Название', max_length=100)
    created_at = models.DateTimeField("Создана", auto_now_add=True)
    is_closed = models.BooleanField("Закрыта", default=False)
    closed_at = models.DateTimeField("Дата закрытия", null=True, blank=True)

    class Meta:
        verbose_name = "Категория"
        verbose_name_plural = "Категории"
        ordering = ['-is_closed', 'name']
        unique_together = (('user', 'name'),)

    def __str__(self):
        return f'{self.name} ({self.user.username})'

    def get_absolute_url(self):
        return reverse('todo:category_detail', kwargs={'pk': self.pk})

    def save(self, *args, **kwargs):
        if self.is_closed and not self.closed_at:
            self.closed_at = timezone.now()
        elif not self.is_closed:
            self.closed_at = None
        super().save(*args, **kwargs)


class Task(models.Model):
    PRIORITY_CHOICES = [
        ('low', 'Низкий'),
        ('medium', 'Средний'),
        ('high', 'Высокий'),
        ('very_high', 'Очень высокий'),
    ]

    STATUS_CHOICES = [
        ('pending', 'Ожидает'),
        ('in_progress', 'В процессе'),
        ('completed', 'Завершена'),
        ('cancelled', 'Отменена'),
    ]

    user = models.ForeignKey(User, on_delete=models.CASCADE)
    category = models.ForeignKey(
        Category,
        on_delete=models.SET_NULL,
        related_name='tasks',
        verbose_name='Категория',
        blank=True,
        null=True,
    )
    title = models.CharField('Название задачи', max_length=200)
    description = models.TextField('Описание', blank=True, null=True)
    priority = models.CharField(
        'Приоритет',
        max_length=10,
        choices=PRIORITY_CHOICES,
        default='medium'
    )
    status = models.CharField(
        'Статус',
        max_length=20,
        choices=STATUS_CHOICES,
        default='pending'
    )
    start_date = models.DateTimeField('Дата начала', blank=True, null=True)
    end_date = models.DateTimeField('Дата окончания', blank=True, null=True)
    created_at = models.DateTimeField('Дата создания', auto_now_add=True)
    updated_at = models.DateTimeField('Последнее обновление', auto_now=True)
    is_holiday = models.BooleanField(default=False, verbose_name="Это праздник?")

    def save(self, *args, **kwargs):
        now = timezone.now()
        if self.start_date and now >= self.start_date and self.status == 'pending':
            self.status = 'in_progress'
        super().save(*args, **kwargs)

    def get_priority_badge_color(self):
        colors = {
            'low': 'success',
            'medium': 'warning',
            'high': 'danger',
            'very_high': 'dark'
        }
        return colors.get(self.priority, 'secondary')

    def __str__(self):
        return f'{self.title} ({self.get_status_display()})'

    class Meta:
        verbose_name = 'Задача'
        verbose_name_plural = 'Задачи'
        ordering = ['-priority', 'start_date']


class RecurringEvent(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    title = models.CharField('Название', max_length=100)
    description = models.TextField('Описание', blank=True, null=True)
    EVENT_TYPE_CHOICES = [
        ('birthday', 'День рождения'),
        ('anniversary', 'Годовщина'),
        ('holiday', 'Праздник'),
        ('custom', 'Пользовательское'),
    ]
    event_type = models.CharField('Тип события', max_length=100, choices=EVENT_TYPE_CHOICES)
    day = models.IntegerField('День')
    month = models.IntegerField('Месяц')
    is_active = models.BooleanField('Активно', default=True)
    category = models.ForeignKey(
        Category,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        verbose_name='Категория'
    )

    def __str__(self):
        return f'{self.title} ({self.day}.{self.month})'

    class Meta:
        verbose_name = 'Пользовательское событие'
        verbose_name_plural = 'Пользовательские события'
        unique_together = ('user', 'day', 'month', 'title')

    def get_date_in_year(self, year):
        try:
            return date(year, self.month, self.day)
        except ValueError:
            if self.month == 2 and self.day == 29:
                return date(year, 2, 28)
            raise
