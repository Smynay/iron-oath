import {
  BLOCKS,
  BLOCK_IDS,
  CONSTRUCTION,
  UPGRADES,
  UPGRADE_IDS,
  WEAPONS,
  WEAPON_IDS,
  ZIGGURATS,
  ZIGGURAT_IDS,
} from "./config";

export function appTemplate(): string {
  return `
    <div class="app">
      <header class="topbar">
        <div class="brand"><i class="ph ph-castle" aria-hidden="true"></i><span>ЖЕЛЕЗНАЯ КЛЯТВА</span></div>
        <div class="castle-status castle-status--left">
          <div class="status-line"><span id="left-name">ВАШ ЗАМОК</span><strong id="left-hp">720 / 720</strong></div>
          <div class="health-track"><div id="left-health" class="health-fill health-fill--left"></div></div>
        </div>
        <div class="round-clock"><span id="round-label">ДО КОНЦА ОСАДЫ</span><strong id="timer">10:00</strong></div>
        <div class="castle-status castle-status--right">
          <div class="status-line"><span id="right-name">ЗАМОК СОПЕРНИКА</span><strong id="right-hp">720 / 720</strong></div>
          <div class="health-track"><div id="right-health" class="health-fill health-fill--right"></div></div>
        </div>
        <div class="top-actions">
          <button class="icon-button" data-action="theme" aria-label="Переключить тему" title="Переключить тему"><i class="ph ph-sun" aria-hidden="true"></i></button>
          <button class="icon-button" data-action="help" aria-label="Как играть" title="Как играть"><i class="ph ph-question" aria-hidden="true"></i></button>
        </div>
      </header>

      <main class="battle-shell">
        <canvas id="battle" tabindex="0" aria-label="Поле боя. Стрелки меняют угол и силу, Enter запускает снаряд."></canvas>
        <div id="aim-readout" class="aim-readout"><span><i class="ph ph-arrows-out-line-vertical"></i> <b id="angle-value">45°</b></span><span><i class="ph ph-gauge"></i> <b id="power-value">65%</b></span></div>
        <div id="battle-event" class="battle-event" aria-live="polite">Приготовьтесь к осаде</div>
        <div id="field-help" class="field-help"><span>↑↓ угол</span><span>←→ сила</span><span>ENTER выстрел</span></div>
      </main>

      <section id="build-deck" class="build-deck" aria-label="Строительство крепости" hidden>
        <div class="build-summary">
          <div class="section-heading"><h2>Строительство крепости</h2><i class="ph ph-blueprint"></i></div>
          <div class="build-budget"><span>Осталось</span><strong id="build-gold">${CONSTRUCTION.budget}</strong><small>из ${CONSTRUCTION.budget} золота</small></div>
          <p id="build-status">Выберите зиккурат для ядра и расставьте блоки на своей половине поля.</p>
          <button class="primary-button ready-button" data-action="ready" disabled>Готов к осаде</button>
        </div>
        <div class="build-catalog">
          <div class="section-heading"><h2>Зиккурат — ядро крепости</h2><span>ОБЯЗАТЕЛЬНО</span></div>
          <div class="ziggurat-grid">
            ${ZIGGURAT_IDS.map((id) => {
              const item = ZIGGURATS[id];
              return `<button class="build-option" data-ziggurat="${id}" aria-pressed="false">
                <span><strong>${item.name}</strong><small>${item.width} × ${item.height}</small></span>
                <b>${item.hp} HP</b><span class="build-price"><i class="ph ph-coin"></i>${item.cost}</span>
              </button>`;
            }).join("")}
          </div>
        </div>
        <div class="build-catalog">
          <div class="section-heading"><h2>Строительные блоки</h2><span>КЛАВИШИ 1–3</span></div>
          <div class="block-grid">
            ${BLOCK_IDS.map((id, index) => {
              const item = BLOCKS[id];
              return `<button class="build-option${id === "stone" ? " selected" : ""}" data-block="${id}" aria-pressed="${id === "stone"}">
                <span class="weapon-key">${index + 1}</span><i class="ph ${item.icon}" aria-hidden="true"></i>
                <span><strong>${item.name}</strong><small>${item.hp} HP · ${(item.cost / item.hp).toFixed(2)} зол./HP</small></span>
                <span class="build-price"><i class="ph ph-coin"></i>${item.cost}</span>
              </button>`;
            }).join("")}
            <button class="build-option erase-option" data-action="erase" aria-pressed="false"><i class="ph ph-eraser" aria-hidden="true"></i><span><strong>Убрать блок</strong><small>Полный возврат стоимости</small></span></button>
          </div>
        </div>
      </section>

      <section id="command-deck" class="command-deck" aria-label="Управление осадой">
        <div class="weapons-panel">
          <div class="section-heading"><h2>Осадный арсенал</h2><span>КЛАВИШИ 1–4</span></div>
          <div class="weapon-grid">
            ${WEAPON_IDS.map((id, index) => {
              const weapon = WEAPONS[id];
              return `<button class="weapon-card${id === "stone" ? " selected" : ""}" data-weapon="${id}" aria-pressed="${id === "stone"}">
                <span class="weapon-key">${index + 1}</span><i class="ph ${weapon.icon}" aria-hidden="true"></i>
                <span class="weapon-copy"><strong>${weapon.name}</strong><small>${weapon.description}</small></span>
                <span class="weapon-price" data-price="${id}"><i class="ph ph-coin"></i>${weapon.cost}</span>
                <span class="weapon-lock" data-lock="${id}"><i class="ph ph-lock"></i>${weapon.unlock}</span>
                <span class="cooldown-track"><span data-cooldown="${id}"></span></span>
              </button>`;
            }).join("")}
          </div>
          <button class="fire-button" data-action="fire"><i class="ph ph-crosshair"></i><span>ОГОНЬ</span><kbd>ENTER</kbd></button>
        </div>

        <div class="forge-panel">
          <div class="section-heading"><h2>Королевская казна</h2><i class="ph ph-vault"></i></div>
          <div class="gold-count"><i class="ph ph-coin"></i><strong id="gold">90</strong><span id="income">+3 / сек</span></div>
          <button class="forge-button" data-action="click"><span>ДОБЫТЬ ЗОЛОТО</span><strong id="click-gain">+2</strong><kbd>SPACE</kbd></button>
          <div class="forge-stats"><span><i class="ph ph-mouse"></i><b id="clicks">0</b> добыч</span><span><i class="ph ph-crosshair"></i><b id="shots">0</b> залпов</span></div>
        </div>

        <div class="upgrades-panel">
          <div class="section-heading"><h2>Развитие замка</h2><span>МАКС. 5 УР.</span></div>
          <div class="upgrade-list">
            ${UPGRADE_IDS.map((id) => {
              const upgrade = UPGRADES[id];
              return `<button class="upgrade-row" data-upgrade="${id}">
                <i class="ph ${upgrade.icon}" aria-hidden="true"></i>
                <span><strong>${upgrade.name}</strong><small>${upgrade.description}</small></span>
                <span class="upgrade-buy"><b data-level="${id}">0 / 5</b><small data-cost="${id}">${upgrade.baseCost}</small></span>
              </button>`;
            }).join("")}
          </div>
        </div>

        <section class="roulette-panel" aria-label="Рулетка">
          <div class="roulette-heading">
            <div class="section-heading"><h2>Рулетка</h2><span>ЕВРОПЕЙСКОЕ КОЛЕСО · 0–36</span></div>
            <p>Красное / чёрное — ×2 · зелёный ноль — ×36</p>
          </div>
          <div class="roulette-window" aria-label="Лента чисел рулетки">
            <div id="roulette-track" class="roulette-track"></div>
            <span class="roulette-marker" aria-hidden="true"></span>
          </div>
          <div class="roulette-controls">
            <label class="roulette-stake">Ставка <span><input id="roulette-stake" type="number" min="1" max="1000000" step="1" value="10" inputmode="numeric"><i class="ph ph-coin" aria-hidden="true"></i></span></label>
            <div class="roulette-bets" role="group" aria-label="Выберите цвет">
              <button class="roulette-bet roulette-bet--red" data-roulette="red"><span></span>Красное <small>×2</small></button>
              <button class="roulette-bet roulette-bet--black" data-roulette="black"><span></span>Чёрное <small>×2</small></button>
              <button class="roulette-bet roulette-bet--green" data-roulette="green"><span></span>Зелёное <small>×36</small></button>
            </div>
            <p id="roulette-result" class="roulette-result" aria-live="polite">Выберите сумму и цвет</p>
          </div>
        </section>
      </section>
    </div>

    <div id="menu" class="overlay">
      <section class="menu-panel" role="dialog" aria-modal="true" aria-labelledby="game-title">
        <div class="menu-intro">
          <div class="menu-mark"><i class="ph ph-castle"></i></div>
          <h1 id="game-title">Железная<br>клятва</h1>
          <p>Два замка. Десять минут.<br>Останется только один.</p>
          <div class="menu-rules"><span><i class="ph ph-cube"></i>Настоящие обрушения</span><span><i class="ph ph-users"></i>Дуэль один на один</span><span><i class="ph ph-timer"></i>Ровно 10 минут</span></div>
        </div>
        <div class="menu-actions">
          <div id="mode-picker">
            <h2>Выберите бой</h2>
            <button class="primary-button training-button" data-action="training"><span><b>Начать тренировку</b><small>Бой против командира с ИИ</small></span><i class="ph ph-arrow-right"></i></button>
            <div class="divider"><span>ИЛИ НАПРЯМУЮ</span></div>
            <div class="p2p-actions"><button class="secondary-button" data-action="host"><i class="ph ph-plus"></i>Создать P2P</button><button class="secondary-button" data-action="join"><i class="ph ph-sign-in"></i>Войти по коду</button></div>
            <p class="network-note"><i class="ph ph-shield-check"></i>Без игрового сервера и регистрации. Код приглашения передаётся сопернику вручную.</p>
            <button class="text-button" data-action="help"><i class="ph ph-keyboard"></i>Управление и правила</button>
          </div>
          <div id="connection-pane" hidden>
            <button class="text-button back-button" data-action="cancel-peer"><i class="ph ph-arrow-left"></i>Назад</button>
            <h2 id="peer-title">Создать P2P-дуэль</h2>
            <ol id="host-steps" class="connection-steps">
              <li><span>1</span><div><label for="offer-output">Передайте приглашение сопернику</label><textarea id="offer-output" readonly placeholder="Нажмите «Сформировать приглашение»"></textarea><div class="inline-actions"><button class="secondary-button" data-action="create-offer">Сформировать приглашение</button><button class="icon-button" data-action="copy-offer" aria-label="Копировать приглашение"><i class="ph ph-copy"></i></button></div></div></li>
              <li><span>2</span><div><label for="answer-input">Вставьте ответ соперника</label><textarea id="answer-input" placeholder="Код ответа"></textarea><button class="primary-button" data-action="accept-answer">Установить соединение</button></div></li>
            </ol>
            <ol id="join-steps" class="connection-steps" hidden>
              <li><span>1</span><div><label for="offer-input">Вставьте приглашение хоста</label><textarea id="offer-input" placeholder="Код приглашения"></textarea><button class="secondary-button" data-action="accept-offer">Создать ответ</button></div></li>
              <li><span>2</span><div><label for="answer-output">Передайте ответ хосту</label><textarea id="answer-output" readonly placeholder="Здесь появится код ответа"></textarea><button class="secondary-button" data-action="copy-answer"><i class="ph ph-copy"></i>Копировать ответ</button><p class="waiting-note"><i class="ph ph-hourglass"></i>Бой начнётся после подключения хоста.</p></div></li>
            </ol>
            <p id="network-status" class="network-status" aria-live="polite">WebRTC готов к подключению</p>
          </div>
        </div>
      </section>
    </div>

    <div id="help" class="overlay" hidden>
      <section class="help-panel" role="dialog" aria-modal="true" aria-labelledby="help-title">
        <button class="icon-button close-button" data-action="close-help" aria-label="Закрыть справку"><i class="ph ph-x"></i></button>
        <h2 id="help-title">Как вести осаду</h2>
        <p>Перед боем выберите зиккурат и потратьте до 600 золота на крепость. Дерево дешевле за 1 HP, железо позволяет разместить больше прочности на одной клетке. В P2P раунд начинается после готовности обоих игроков.</p>
        <p>Разрушьте центральное ядро вражеского замка. Если время истечёт, победит замок с более прочным ядром.</p>
        <div class="help-grid"><div><h3>Экономика</h3><p>Нажимайте Space или кнопку добычи. Вкладывайтесь в шахты, чтобы получать золото даже во время прицеливания.</p></div><div><h3>Тактика</h3><p>Камни пробивают точечно, огонь бьёт по площади, веер разрушает стены, таран эффективен по нижним ярусам.</p></div></div>
        <div class="key-list"><span><kbd>1–3</kbd> материал при строительстве</span><span><kbd>Delete</kbd> убрать блок при строительстве</span><span><kbd>1–4</kbd> выбрать оружие</span><span><kbd>↑ ↓</kbd> изменить угол</span><span><kbd>← →</kbd> изменить силу</span><span><kbd>Enter</kbd> выстрелить</span><span><kbd>Space</kbd> добыть золото</span><span><kbd>Esc</kbd> закрыть окно</span></div>
        <p class="help-tip"><i class="ph ph-lightbulb"></i>Мышь тоже работает: наведите прицел на поле и нажмите для выстрела.</p>
      </section>
    </div>

    <div id="disconnect" class="overlay" hidden>
      <section class="result-panel" role="dialog" aria-modal="true" aria-labelledby="disconnect-title">
        <i class="ph ph-plugs-connected result-crown" aria-hidden="true"></i>
        <h2 id="disconnect-title">Соперник отключился</h2>
        <p id="disconnect-copy">P2P-соединение закрыто. Можно вернуться в меню и создать новую дуэль.</p>
        <button class="primary-button" data-action="menu">Вернуться в меню</button>
      </section>
    </div>

    <div id="result" class="overlay" hidden>
      <section class="result-panel" role="dialog" aria-modal="true" aria-labelledby="result-title">
        <i class="ph ph-crown result-crown"></i><h2 id="result-title">Победа</h2><p id="result-copy">Вражеское ядро уничтожено.</p>
        <div class="result-stats"><span><b id="result-shots">0</b>залпов</span><span><b id="result-clicks">0</b>добыч</span><span><b id="result-upgrades">0</b>улучшений</span></div>
        <button class="primary-button" data-action="restart">Сразиться снова</button><button class="text-button" data-action="menu">Вернуться в меню</button>
      </section>
    </div>`;
}
