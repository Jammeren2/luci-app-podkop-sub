'use strict';
'require view';
'require ui';
'require fs';
'require uci';
'require dom';
'require rpc';

var CFG = 'podkop_sub';
var BIN = '/usr/bin/podkop-sub';
var LANG_KEY = 'podkop_sub_lang';
var JOB_KEY = 'podkop_sub_job';

// This is an on-demand helper, not a network service. Commit only its own
// settings: uci.apply() applies every pending config and fails with ubus code 5
// when nothing changed (for example, loading the same subscription twice).
var callCommit = rpc.declare({
	object: 'uci',
	method: 'commit',
	params: [ 'config' ],
	reject: true
});

var I18N = {
	en: {
		page_title: 'Podkop: update from subscription',
		page_desc: 'Fetches proxy links from a subscription (Happ-style JSON, or a base64/plain links list such as https://happ.wschat.ru/s/Name) and writes them into the podkop MAIN section (urltest mode). vless, ss, trojan and hysteria2 are supported. Manual links are always added first. The existing list is overwritten only on a successful fetch.',
		language: 'Language',
		sub_url: 'Subscription URL',
		manual_links: 'Manual links (one per line)',
		manual_hint: 'Always added, even if the subscription is unavailable.',
		exclude: 'Exclude profiles (substring, one per line)',
		exclude_hint: 'A profile is skipped if its name contains any of these strings (case-insensitive).',
		profiles: 'Subscription profiles',
		load_profiles: 'Load subscription profiles',
		profiles_placeholder: 'Press “Load subscription profiles” to choose which to add.',
		loading: 'Loading subscription…',
		fetch_failed: 'Failed to fetch the subscription: ',
		th_add: 'Add',
		th_profile: 'Profile',
		th_nodes: 'Nodes',
		checklist_hint: 'Uncheck a profile to skip it. Changes are reflected in the “Exclude” field above; click “Save”.',
		btn_save: 'Save',
		btn_update: 'Update links in podkop',
		btn_restore: 'Restore',
		saved: 'Settings saved.',
		queued: 'Update queued on the router. You may leave this page; the operation continues in the background.',
		reconnecting: 'Waiting for the router to respond; services may be restarting. The update will not be submitted again.',
		wait_expired: 'The final result is not confirmed yet. Check status again; do not submit another update.',
		check_status: 'Check update status',
		stage_starting: 'Starting background update…',
		stage_fetching: 'Downloading subscription…',
		stage_writing: 'Preparing and saving links…',
		stage_reloading: 'Podkop is reloading its services. This may take several minutes…',
		stage_checking: 'Waiting for sing-box to become ready…',
		stage_rolling_back: 'Restoring the previous configuration…',
		status_fmt: 'Currently in podkop.%s — %d links',
		wrote_fmt: 'Wrote %d links (subscription %d, manual %d). podkop is applying, sing-box is restarting…',
		applied_fmt: 'Done. Applied %d links (subscription %d, manual %d).',
		rolled_back: 'Rolled back: ',
		singbox_rejected: 'sing-box rejected the new links',
		still_applying: 'podkop is still applying changes. Check status a bit later.',
		apply_finished: 'Apply finished.',
		update_error: 'Update error: ',
		error: 'Error: ',
		restore_confirm: 'Restore the previous link list from backup?',
		restored: 'Link list restored from backup.',
		restore_failed: 'Restore failed: '
	},
	ru: {
		page_title: 'Podkop: обновление по подписке',
		page_desc: 'Загружает прокси-ссылки из подписки (Happ-формат JSON или base64/обычный список ссылок, например https://happ.wschat.ru/s/Name) и записывает их в секцию MAIN podkop (режим urltest). Поддерживаются vless, ss, trojan и hysteria2. Ручные ссылки всегда добавляются первыми. Существующий список перезаписывается только при успешной загрузке.',
		language: 'Язык',
		sub_url: 'Ссылка на подписку',
		manual_links: 'Ручные ссылки (по одной в строке)',
		manual_hint: 'Добавляются всегда, даже если подписка недоступна.',
		exclude: 'Исключать профили (подстрока, по одной в строке)',
		exclude_hint: 'Профиль не добавляется, если его название содержит любую из строк (без учёта регистра).',
		profiles: 'Профили подписки',
		load_profiles: 'Загрузить профили подписки',
		profiles_placeholder: 'Нажмите «Загрузить профили подписки», чтобы выбрать, какие добавлять.',
		loading: 'Загрузка подписки…',
		fetch_failed: 'Не удалось получить подписку: ',
		th_add: 'Добавлять',
		th_profile: 'Профиль',
		th_nodes: 'Нод',
		checklist_hint: 'Снимите галочку — профиль не будет добавлен. Изменения отражаются в поле «Исключать» выше; нажмите «Сохранить».',
		btn_save: 'Сохранить',
		btn_update: 'Обновить ссылки в podkop',
		btn_restore: 'Откатить',
		saved: 'Настройки сохранены.',
		queued: 'Задание принято роутером. Можно закрыть страницу — операция продолжится в фоне.',
		reconnecting: 'Ждём ответа роутера: службы могут перезапускаться. Повторно применять ссылки не будем.',
		wait_expired: 'Итог ещё не подтверждён. Проверьте статус повторно, не запускайте новое применение.',
		check_status: 'Проверить статус применения',
		stage_starting: 'Запуск фонового обновления…',
		stage_fetching: 'Загрузка подписки…',
		stage_writing: 'Подготовка и сохранение ссылок…',
		stage_reloading: 'Podkop перезапускает службы. Это может занять несколько минут…',
		stage_checking: 'Ожидание готовности sing-box…',
		stage_rolling_back: 'Восстановление предыдущей конфигурации…',
		status_fmt: 'Сейчас в podkop.%s — %d ссылок',
		wrote_fmt: 'Записано %d ссылок (из подписки %d, ручных %d). podkop применяет, sing-box перезапускается…',
		applied_fmt: 'Готово. Применено %d ссылок (из подписки %d, ручных %d).',
		rolled_back: 'Откат: ',
		singbox_rejected: 'sing-box не принял новые ссылки',
		still_applying: 'podkop всё ещё применяет изменения. Проверьте статус чуть позже.',
		apply_finished: 'Применение завершено.',
		update_error: 'Ошибка обновления: ',
		error: 'Ошибка: ',
		restore_confirm: 'Вернуть предыдущий список ссылок из бэкапа?',
		restored: 'Список ссылок восстановлен из бэкапа.',
		restore_failed: 'Не удалось восстановить: '
	}
};

var lang = 'en';
try { lang = localStorage.getItem(LANG_KEY) || 'en'; } catch (e) {}
if (!I18N[lang]) lang = 'en';
function t(k) { var d = I18N[lang] || I18N.en; return (d[k] != null) ? d[k] : (I18N.en[k] != null ? I18N.en[k] : k); }

function getList(opt) {
	var v = uci.get(CFG, 'config', opt);
	if (v == null) return [];
	return Array.isArray(v) ? v : [v];
}
function valOf(id, fallback) { var el = document.getElementById(id); return el ? el.value : fallback; }
function linesOf(id) {
	var el = document.getElementById(id);
	if (!el) return [];
	return (el.value || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
}

return view.extend({
	load: function () {
		return uci.load(CFG).then(function () { return uci.load('podkop').catch(function () {}); });
	},

	render: function () {
		var self = this;
		var root = E('div', { 'class': 'cbi-map' });
		var applyBusy = false, monitoring = false, activeJob = '';
		try { activeJob = localStorage.getItem(JOB_KEY) || ''; } catch (e) {}

		function notify(msg, type) { ui.addNotification(null, E('p', {}, msg), type || 'info'); }
		function statusBoxEl() { return document.getElementById('ps-status'); }
		function operationText(text) {
			var box = document.getElementById('ps-operation');
			if (box) box.textContent = text;
		}
		function setBusy(busy) {
			applyBusy = busy;
			['ps-save', 'ps-update', 'ps-restore', 'ps-load'].forEach(function (id) {
				var button = document.getElementById(id); if (button) button.disabled = busy;
			});
		}
		function rememberJob(job) {
			activeJob = job;
			try { if (job) localStorage.setItem(JOB_KEY, job); else localStorage.removeItem(JOB_KEY); } catch (e) {}
		}

		function persist() {
			var url = (valOf('ps-url', '') || '').trim();
			var man = linesOf('ps-manual');
			var exc = linesOf('ps-excl');
			uci.set(CFG, 'config', 'sub_url', url);
			if (man.length) uci.set(CFG, 'config', 'manual_link', man); else uci.unset(CFG, 'config', 'manual_link');
			if (exc.length) uci.set(CFG, 'config', 'exclude', exc); else uci.unset(CFG, 'config', 'exclude');
			return uci.save().then(function () { return callCommit(CFG); });
		}

		function refreshStatus() {
			return fs.exec(BIN, ['status']).then(function (r) {
				var b = statusBoxEl(); if (!b) return;
				try { var j = JSON.parse(r.stdout || '{}'); b.textContent = t('status_fmt').format(j.section, j.count); }
				catch (e) { b.textContent = ''; }
			}).catch(function () {});
		}

		function doSave() { if (applyBusy) return; return persist().then(function () { notify(t('saved'), 'info'); }); }

		function loadProfiles() {
			if (applyBusy) return;
			var box = document.getElementById('ps-profiles');
			dom.content(box, E('em', {}, t('loading')));
			return persist().then(function () { return fs.exec(BIN, ['list']); }).then(function (r) {
				var j = null; try { j = JSON.parse(r.stdout || '{}'); } catch (e) {}
				if (!j || !j.ok) {
					dom.content(box, E('span', { 'style': 'color:#a00' }, t('fetch_failed') + ((j && j.error) || (r.stderr || r.stdout || '').slice(0, 200))));
					return;
				}
				var rows = [ E('tr', {}, [
					E('th', { 'style': 'width:6em' }, t('th_add')),
					E('th', {}, t('th_profile')),
					E('th', { 'style': 'width:5em' }, t('th_nodes'))
				]) ];
				j.profiles.forEach(function (p) {
					var cb = E('input', { 'type': 'checkbox' });
					cb.checked = !p.excluded;
					cb.addEventListener('change', function () {
						var ex = linesOf('ps-excl'); var lname = (p.name || '').toLowerCase();
						if (cb.checked) ex = ex.filter(function (s) { return lname.indexOf(s.toLowerCase()) < 0; });
						else if (!ex.some(function (s) { return lname.indexOf(s.toLowerCase()) >= 0; })) ex.push(p.name);
						var e2 = document.getElementById('ps-excl'); if (e2) e2.value = ex.join('\n');
					});
					rows.push(E('tr', {}, [
						E('td', {}, cb),
						E('td', { 'style': p.excluded ? 'color:#999' : '' }, p.name),
						E('td', {}, '' + p.nodes)
					]));
				});
				dom.content(box, [
					E('p', { 'style': 'margin:4px 0;color:#666' }, t('checklist_hint')),
					E('table', { 'class': 'table', 'style': 'max-width:640px' }, rows)
				]);
			}).catch(function (e) { dom.content(box, E('span', { 'style': 'color:#a00' }, '' + e)); });
		}

		function sleep(ms) { return new Promise(function (res) { window.setTimeout(res, ms); }); }
		function pollResult(job, deadline) {
			if (Date.now() >= deadline) {
				operationText(t('wait_expired'));
				return Promise.resolve(); // Unknown is not success. Keep the job and update lock.
			}
			return fs.exec(BIN, ['result', job]).then(function (r) {
				var j = JSON.parse(r.stdout || '{}');
				if (j.job_id !== job || j.pending || j.unknown || j.idle) {
					operationText(j.job_id === job && j.pending ? t('stage_' + (j.stage || 'starting')) : t('reconnecting'));
					return false;
				}
				var msg, type;
				if (j.ok === true && j.applied) {
					msg = t('applied_fmt').format(j.total, j.from_sub, j.manual); type = 'info';
				} else if (j.ok === false) {
					msg = (j.rolledback ? t('rolled_back') : t('update_error')) + (j.error || t('singbox_rejected')); type = 'error';
				} else {
					operationText(t('reconnecting')); return false;
				}
				operationText(msg); notify(msg, type);
				rememberJob(''); setBusy(false);
				return refreshStatus().then(function () { return true; });
			}, function () {
				operationText(t('reconnecting')); return false;
			}).catch(function () {
				// Interrupted HTTP responses / partial JSON are recoverable too.
				operationText(t('reconnecting')); return false;
			}).then(function (done) {
				if (!done) return sleep(5000).then(function () { return pollResult(job, deadline); });
			});
		}

		function monitorJob() {
			if (!activeJob || monitoring) return Promise.resolve();
			setBusy(true); monitoring = true;
			return pollResult(activeJob, Date.now() + 20 * 60 * 1000).finally(function () { monitoring = false; });
		}

		function doUpdate() {
			if (applyBusy) return Promise.resolve();
			setBusy(true);
			return persist().then(function () {
				// Store correlation ID before sending; a lost acknowledgement must
				// lead to status checks, never a second update or an old success.
				rememberJob('ui-' + Date.now() + '-' + Math.random().toString(36).slice(2));
				operationText(t('queued'));
				return fs.exec(BIN, ['update', activeJob]).then(function (r) {
					var j = null; try { j = JSON.parse(r.stdout || '{}'); } catch (e) {}
					if (j && j.ok === false) {
						notify(t('update_error') + (j.error || ''), 'error');
						operationText(t('update_error') + (j.error || ''));
						rememberJob(''); setBusy(false); return;
					}
					if (j && j.job_id) rememberJob(j.job_id);
					return monitorJob();
				}, function () {
					operationText(t('reconnecting'));
					return monitorJob();
				});
			}, function (e) {
				setBusy(false); notify(t('error') + e, 'error');
			});
		}

		function doRestore() {
			if (applyBusy) return;
			if (!confirm(t('restore_confirm'))) return;
			return fs.exec(BIN, ['restore']).then(function (r) {
				var j = null; try { j = JSON.parse(r.stdout || '{}'); } catch (e) {}
				if (j && j.ok) notify(t('restored'), 'info');
				else notify(t('restore_failed') + ((j && j.error) || (r.stderr || '').slice(0, 200)), 'error');
				return refreshStatus();
			});
		}

		// Build the UI body from the given field state: {url, manual, excl}
		function build(state) {
			var langSel = E('select', { 'style': 'width:auto' }, [
				E('option', { 'value': 'en' }, 'English'),
				E('option', { 'value': 'ru' }, 'Русский')
			]);
			langSel.value = lang;
			langSel.addEventListener('change', function () {
				var cur = { url: valOf('ps-url', state.url), manual: valOf('ps-manual', state.manual), excl: valOf('ps-excl', state.excl) };
				lang = langSel.value; try { localStorage.setItem(LANG_KEY, lang); } catch (e) {}
				dom.content(root, build(cur));
				setBusy(applyBusy);
				refreshStatus();
			});

			var urlInput = E('input', { 'id': 'ps-url', 'type': 'text', 'value': state.url, 'placeholder': 'https://example.com/subscription', 'style': 'width:100%' });
			var manualTA = E('textarea', { 'id': 'ps-manual', 'rows': 5, 'style': 'width:100%;font-family:monospace;white-space:pre' }, state.manual);
			var exclTA   = E('textarea', { 'id': 'ps-excl', 'rows': 4, 'style': 'width:100%' }, state.excl);

			return [
				E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px' }, [
					E('h2', { 'style': 'margin:0' }, t('page_title')),
					E('div', {}, [ E('label', { 'style': 'margin-right:6px' }, t('language') + ':'), langSel ])
				]),
				E('div', { 'class': 'cbi-map-descr' }, t('page_desc')),

				E('div', { 'class': 'cbi-section' }, [
					E('div', { 'class': 'cbi-value' }, [
						E('label', { 'class': 'cbi-value-title' }, t('sub_url')),
						E('div', { 'class': 'cbi-value-field' }, urlInput)
					]),
					E('div', { 'class': 'cbi-value' }, [
						E('label', { 'class': 'cbi-value-title' }, t('manual_links')),
						E('div', { 'class': 'cbi-value-field' }, [ manualTA, E('div', { 'class': 'cbi-value-description' }, t('manual_hint')) ])
					]),
					E('div', { 'class': 'cbi-value' }, [
						E('label', { 'class': 'cbi-value-title' }, t('exclude')),
						E('div', { 'class': 'cbi-value-field' }, [ exclTA, E('div', { 'class': 'cbi-value-description' }, t('exclude_hint')) ])
					])
				]),

				E('div', { 'class': 'cbi-section' }, [
					E('h3', {}, t('profiles')),
					E('button', { 'id': 'ps-load', 'class': 'btn cbi-button cbi-button-action', 'click': ui.createHandlerFn(self, loadProfiles) }, t('load_profiles')),
					E('div', { 'id': 'ps-profiles', 'style': 'margin-top:6px' }, E('em', {}, t('profiles_placeholder')))
				]),

				E('div', { 'class': 'cbi-section' }, [
					E('div', { 'id': 'ps-status', 'style': 'margin:6px 0;font-weight:bold' }, ''),
					E('div', { 'id': 'ps-operation', 'role': 'status', 'aria-live': 'polite', 'style': 'margin:8px 0' }, ''),
					E('div', { 'style': 'display:flex;gap:8px;flex-wrap:wrap' }, [
						E('button', { 'id': 'ps-save', 'class': 'btn cbi-button cbi-button-save', 'click': ui.createHandlerFn(self, doSave) }, t('btn_save')),
						E('button', { 'id': 'ps-update', 'class': 'btn cbi-button cbi-button-apply important', 'click': ui.createHandlerFn(self, doUpdate) }, t('btn_update')),
						E('button', { 'id': 'ps-restore', 'class': 'btn cbi-button cbi-button-reset', 'click': ui.createHandlerFn(self, doRestore) }, t('btn_restore')),
						E('button', { 'class': 'btn cbi-button cbi-button-action', 'click': ui.createHandlerFn(self, monitorJob) }, t('check_status'))
					])
				])
			];
		}

		var initial = {
			url: uci.get(CFG, 'config', 'sub_url') || '',
			manual: getList('manual_link').join('\n'),
			excl: getList('exclude').join('\n')
		};
		dom.content(root, build(initial));
		refreshStatus();
		if (activeJob) monitorJob();
		return root;
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
