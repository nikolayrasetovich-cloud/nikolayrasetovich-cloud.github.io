-- TTFBB COMPANY — запланированная публикация о большом обновлении платформы
-- Дата публикации: 7 декабря 2026, 10:00 (Europe/Berlin, UTC+01:00)
-- Скрипт идемпотентный: повторный запуск обновит эту новость, а не создаст дубль.
-- Выполнить в Supabase SQL Editor проекта TTFBB.

DO $$
DECLARE
  v_content_id uuid;
  v_cover text := 'https://images.unsplash.com/photo-1777559542653-944182ce96db?auto=format&fit=crop&fm=jpg&q=85&w=2200';
  v_body text := 'Большое обновление TTFBB охватывает несколько направлений: Bulbie — профили, поиск людей, социальная лента и подписки; истории и подборки «Актуальное»; реакции ❤️ 😂 🔥 😮; уведомления; закрытые профили, запросы на подписку и блокировки; редактор публикаций, круглые аватары и кадрирование; хэштеги; редактирование и удаление сообщений; голосовые сообщения; статусы «онлайн» и «печатает…»; аудио- и видеозвонки на WebRTC; статистика публикаций; мобильная адаптация и тёмная тема. Расписание — маршруты автобусов №235 и №253, маршрутка №114, фильтры по типам транспорта, время отправления и прибытия, управление рейсами. T-MUSIC — поиск музыки, избранное, персональная «Моя волна», ежедневный плейлист, пользовательские плейлисты и управление очередью воспроизведения. Раздел Clips временно отложен и в обзор не включён.';
  v_excerpt text := 'Большое обновление TTFBB: социальная платформа Bulbie, расписание автобусов и маршруток, а также музыкальный сервис T-MUSIC с персональными подборками и плейлистами.';
BEGIN
  SELECT id INTO v_content_id
  FROM public.content_items
  WHERE slug IN ('bulbie-preview-3-update', 'ttfbb-platform-update')
    AND type = 'news'
  ORDER BY CASE WHEN slug = 'ttfbb-platform-update' THEN 0 ELSE 1 END
  LIMIT 1;

  IF v_content_id IS NULL THEN
    INSERT INTO public.content_items
      (type, title, slug, description, category, cover_path, status, published_at, created_by)
    VALUES
      ('news',
       'TTFBB обновляется: Bulbie, расписание и T-MUSIC',
       'ttfbb-platform-update',
       'Большой обзор обновлений социальной платформы Bulbie, транспортного расписания и музыкального сервиса T-MUSIC.',
       'TTFBB UPDATE',
       v_cover,
       'published',
       TIMESTAMPTZ '2026-12-07 10:00:00+01',
       COALESCE(
         (SELECT user_id FROM public.user_roles WHERE role = 'admin' LIMIT 1),
         (SELECT user_id FROM public.user_roles WHERE role = 'editor' LIMIT 1)
       ))
    RETURNING id INTO v_content_id;
  ELSE
    UPDATE public.content_items
    SET title = 'TTFBB обновляется: Bulbie, расписание и T-MUSIC',
        slug = 'ttfbb-platform-update',
        description = 'Большой обзор обновлений социальной платформы Bulbie, транспортного расписания и музыкального сервиса T-MUSIC.',
        category = 'TTFBB UPDATE',
        cover_path = v_cover,
        status = 'published',
        published_at = TIMESTAMPTZ '2026-12-07 10:00:00+01'
    WHERE id = v_content_id;
  END IF;

  IF EXISTS (SELECT 1 FROM public.news_articles WHERE content_id = v_content_id) THEN
    UPDATE public.news_articles
    SET excerpt = v_excerpt,
        body = v_body,
        page_url = '/newswire/ttfbb-platform-update.html'
    WHERE content_id = v_content_id;
  ELSE
    INSERT INTO public.news_articles (content_id, excerpt, body, page_url)
    VALUES (v_content_id, v_excerpt, v_body, '/newswire/ttfbb-platform-update.html');
  END IF;
END $$;
