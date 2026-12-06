-- TTFBB COMPANY — запланированная публикация о Bulbie Preview #3
-- Дата публикации: 7 декабря 2026, 10:00 (Europe/Berlin, UTC+01:00)
-- Скрипт идемпотентный: повторный запуск обновит эту новость, а не создаст дубль.
-- Выполнить в Supabase SQL Editor проекта TTFBB.

DO $$
DECLARE
  v_content_id uuid;
  v_cover text := 'https://images.unsplash.com/photo-1777559542653-944182ce96db?auto=format&fit=crop&fm=jpg&q=85&w=2200';
  v_body text := 'Bulbie в Preview #3 получил полноценные профили, поиск людей, социальную ленту и подписки; истории и подборки «Актуальное»; реакции ❤️ 😂 🔥 😮; расширенные уведомления; закрытые профили, запросы на подписку и блокировки; редактор публикаций с предпросмотром; круглые аватары с кадрированием; хэштеги и поиск по ним; редактирование и удаление сообщений; голосовые сообщения; статусы «онлайн» и «печатает…»; аудио- и видеозвонки на WebRTC без Jitsi; статистику просмотров публикаций; адаптивный интерфейс и тёмную тему. Clips в этот обзор не входит и отложен. Preview #3 — тестовая ветка feature/database-schedule; PR #3 ещё не объединён с production.';
  v_excerpt text := 'Большой обзор Bulbie в Preview #3: профили, лента, истории, приватность, реакции, мессенджер, голосовые сообщения, WebRTC-звонки, статистика, хэштеги, тёмная тема и мобильное обновление.';
BEGIN
  SELECT id INTO v_content_id
  FROM public.content_items
  WHERE slug = 'bulbie-preview-3-update'
    AND type = 'news'
  LIMIT 1;

  IF v_content_id IS NULL THEN
    INSERT INTO public.content_items
      (type, title, slug, description, category, cover_path, status, published_at, created_by)
    VALUES
      ('news',
       'Bulbie выходит на новый уровень: большое обновление Preview #3',
       'bulbie-preview-3-update',
       'Большой обзор всех новых возможностей Bulbie в Preview #3.',
       'BULBIE UPDATE',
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
    SET title = 'Bulbie выходит на новый уровень: большое обновление Preview #3',
        description = 'Большой обзор всех новых возможностей Bulbie в Preview #3.',
        category = 'BULBIE UPDATE',
        cover_path = v_cover,
        status = 'published',
        published_at = TIMESTAMPTZ '2026-12-07 10:00:00+01'
    WHERE id = v_content_id;
  END IF;

  IF EXISTS (SELECT 1 FROM public.news_articles WHERE content_id = v_content_id) THEN
    UPDATE public.news_articles
    SET excerpt = v_excerpt,
        body = v_body,
        page_url = '/news/bulbie-preview3.html'
    WHERE content_id = v_content_id;
  ELSE
    INSERT INTO public.news_articles (content_id, excerpt, body, page_url)
    VALUES (v_content_id, v_excerpt, v_body, '/news/bulbie-preview3.html');
  END IF;
END $$;
