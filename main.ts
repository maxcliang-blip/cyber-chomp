let statusbar = statusbars.create(50, 4, StatusBarKind.Health)
statusbar.setPosition(120, 110)
statusbar.value = 0
statusbar.setStatusBarFlag(StatusBarFlag.None, false)
statusbar.max = 30
let BOSS_ROW = 7
let BOSS_COL = 7
let BOSS_SIZE = 3
let BOSS_ENTRANCE_ROW = BOSS_ROW + 1
let SPEED = 100
let laser_cooldown = 200 // in ms
function isGameplayPaused(): boolean {
    return (gameplayState != "playing" && gameplayState != "boss") || minigameActive != ""
}
interface MenuItem {
    getLabel: () => string
    action: () => void
}

let menuSelection = 0
let menuSprites: fancyText.TextSprite[] = []
let menuTitle: fancyText.TextSprite = null
let menuHint: fancyText.TextSprite = null
let menuHint2: fancyText.TextSprite = null
let activeMenuItems: MenuItem[] = []
let activeMenuColor = 15
let activeMenuSelectedColor = 2

let debugMenuItems: MenuItem[] = [
    { getLabel: () => `Coordinates: ${showCoordinates ? "ON" : "OFF"}`, action: () => { showCoordinates = !showCoordinates; saveSettings(); renderMenuOptions() } },
    { getLabel: () => "Visualize Map", action: () => visualizeMap() },
    { getLabel: () => `Minimap: ${showMinimap ? "ON" : "OFF"}`, action: () => { showMinimap = !showMinimap; saveSettings(); renderMenuOptions() } },
    { getLabel: () => "Resume Game", action: () => closeMenu() }
]

let secretMenuItems: MenuItem[] = [
    { getLabel: () => "Set 100 Lives", action: () => { ghostStepCharges = 99; saveXP(); game.splash("100 Lives Set!") } },
    { getLabel: () => "+10 Skill Points", action: () => { skillpoints += 10; saveXP(); game.splash("+10 Skill Points!") } },
    { getLabel: () => `Red Key: ${hasRedKey ? "ON" : "OFF"}`, action: () => { hasRedKey = !hasRedKey; saveSettings(); renderMenuOptions() } },
    { getLabel: () => "Warp to Boss Door", action: () => { hasRedKey = true; saveSettings(); currentRoomRow = BOSS_ENTRANCE_ROW; currentRoomCol = BOSS_COL - 1; debugPlayerX = 140; debugPlayerY = 60; closeMenu() } },
    { getLabel: () => "Close Menu", action: () => closeMenu() }
]

function openMenu(state: GameplayState, title: string, items: MenuItem[], bgColor: number, titleColor: number, textColor: number, selColor: number) {
    gameplayState = state
    cleanTutorial()
    coordsText = destroyIfExists(coordsText)
    if (popup1 && fancyText.getText(popup1) == "(A)") {
        popup1.setFlag(SpriteFlag.Invisible, true)
        popup1hidden = true
        saveSettings()
    }
    setVisible([minimapSprite, cyberPacman, console1, statusbar, leveltext, bossHpText], false)
    minimapSprite.setFlag(SpriteFlag.Invisible, true)
    pauseAllEnemies()
    pauseBoss()
    debugPlayerX = cyberPacman.x
    debugPlayerY = cyberPacman.y
    controller.moveSprite(cyberPacman, 0, 0)
    pauseButton.setImage(debugIcon)

    let isMain = state == "main"
    if (isMain) {
        scene.setBackgroundImage(getMainMenuBackground())
        pauseButton.setFlag(SpriteFlag.Invisible, true)
    } else {
        bg = image.create(SCREEN_WIDTH, SCREEN_HEIGHT)
        bg.fill(bgColor)
        scene.setBackgroundImage(bg)
    }

    menuTitle = destroyIfExists(menuTitle)
    menuHint = destroyIfExists(menuHint)
    menuHint2 = destroyIfExists(menuHint2)
    menuTitle = makeHudText(title, 80, isMain ? 14 : 18, titleColor, SpriteKind.Hud)
    menuHint = makeHudText(isMain ? "Up/Down: move  Enter/A: select" : "Up/Down: move\nEnter: select Comma: close", 80, isMain ? 104 : 100, textColor, SpriteKind.Hud)

    activeMenuItems = items
    activeMenuColor = textColor
    activeMenuSelectedColor = selColor
    menuOptionY = isMain ? 46 : 38
    menuOptionGap = isMain ? 12 : 11
    menuSelection = 0
    renderMenuOptions()
}

function renderMenuOptions() {
    cleanUIElements(menuSprites)
    for (let k = 0; k < activeMenuItems.length; k++) {
        let prefix = menuSelection == k ? "> " : " "
        let opt = makeHudText(`${prefix}${k + 1}. ${activeMenuItems[k].getLabel()}`, 80, menuOptionY + k * menuOptionGap, menuSelection == k ? activeMenuSelectedColor : activeMenuColor, SpriteKind.Hud)
        menuSprites.push(opt)
    }
}

function closeMenu() {
    menuTitle = destroyIfExists(menuTitle)
    menuHint = destroyIfExists(menuHint)
    menuHint2 = destroyIfExists(menuHint2)
    cleanUIElements(menuSprites)
    restoreGameplayState("debug")
}

let menuOptionY = 38
let menuOptionGap = 11

let mainMenuItems: MenuItem[] = [
    { getLabel: () => "Continue", action: () => startFromMainMenu() },
    { getLabel: () => "New Game", action: () => startNewGame() },
    { getLabel: () => "How to Play", action: () => showHowToPlay() }
]

let mainMenuBackground: Image = null
let howToPlayBackground: Image = null

// Playable "How to Play" tutorial state
let tutorialText: fancyText.TextSprite[] = []
let tutorialGoal: Sprite = null
let tutorialComplete = false
let tutorialRoom = 0
let tutorialEnemies: Sprite[] = []

function getMainMenuBackground(): Image {
    if (!mainMenuBackground) {
        mainMenuBackground = drawMainMenuBackground()
    }
    return mainMenuBackground
}

function getHowToPlayBackground(): Image {
    if (!howToPlayBackground) {
        howToPlayBackground = drawHowToPlayBackground()
    }
    return howToPlayBackground
}

function openMainMenu() {
    openMenu("main", "CYBER CHOMP", mainMenuItems, 1, 9, 15, 2)
}

function showHowToPlay() {
    openMenu("howto", "HOW TO PLAY", [], 1, 9, 15, 2)
    tutorialRoom = 0
    tutorialComplete = false
    // put the player in the tutorial
    cyberPacman.setFlag(SpriteFlag.Invisible, false)
    cyberPacman.setPosition(30, 60)
    // ensure Pac-Man faces right when entering the tutorial
    if (!facingright) {
        cyberPacman.image.flipX()
        facingright = true
    }
    controller.moveSprite(cyberPacman, currentPlayerSpeed(), currentPlayerSpeed())
    pauseButton.setFlag(SpriteFlag.Invisible, true)
    // tutorial state + goal
    cleanTutorial()
    scene.setBackgroundImage(getTutorialBackground(tutorialRoom))
    updateTutorialText()
    // key only in the final room
    if (tutorialRoom == 2) {
        tutorialGoal = sprites.create(makeKeyImage(), SpriteKind.Hud)
        tutorialGoal.setPosition(130, 60)
    }
    // enemies in each tutorial room
    spawnTutorialEnemies()
    // hint (2 rows)
    menuHint = destroyIfExists(menuHint)
    menuHint2 = destroyIfExists(menuHint2)
    menuHint = makeHudText("Arrows: move  Space: fire", 80, 106, 15, SpriteKind.Hud, fancyText.tiny_4, 0.5)
    menuHint2 = makeHudText("Enter: start/back  Comma: back", 80, 116, 15, SpriteKind.Hud, fancyText.tiny_4, 0.5)
}

function updateTutorialText() {
    cleanTutorialText()
    if (tutorialComplete) {
        tutorialText.push(makeHudText("KEY GOT!", 80, 30, 10, SpriteKind.Hud, fancyText.bold_sans_7, 0.5))
        tutorialText.push(makeHudText("PRESS ENTER TO START", 80, 52, 15, SpriteKind.Hud, fancyText.bold_sans_7, 0.5))
        return
    }
    if (tutorialRoom == 0) {
        tutorialText.push(makeHudText("ROOM 1: MOVE", 80, 30, 15, SpriteKind.Hud, fancyText.bold_sans_7, 0.5))
        tutorialText.push(makeHudText("ARROWS: MOVE", 80, 52, 15, SpriteKind.Hud, fancyText.bold_sans_7, 0.5))
    } else if (tutorialRoom == 1) {
        tutorialText.push(makeHudText("ROOM 2: FIRE", 80, 30, 15, SpriteKind.Hud, fancyText.bold_sans_7, 0.5))
        tutorialText.push(makeHudText("SPACE: FIRE", 80, 52, 15, SpriteKind.Hud, fancyText.bold_sans_7, 0.5))
    } else {
        tutorialText.push(makeHudText("ROOM 3: GOAL", 80, 30, 15, SpriteKind.Hud, fancyText.bold_sans_7, 0.5))
        tutorialText.push(makeHudText("GRAB THE RED KEY", 80, 52, 2, SpriteKind.Hud, fancyText.bold_sans_7, 0.5))
    }
}

function spawnTutorialEnemies() {
    cleanTutorialEnemies()
    if (tutorialRoom == 0) {
        // Room 1: no enemies - just practice moving
    } else if (tutorialRoom == 1) {
        let e1 = spawnEnemy(100, 40, 35, 0, 1)
        let e2 = spawnEnemy(100, 80, 35, 0, 1)
        tutorialEnemies.push(e1)
        tutorialEnemies.push(e2)
    } else {
        let e1 = spawnEnemy(90, 45, 35, 0, 2)
        let e2 = spawnEnemy(90, 75, 35, 0, 2)
        let e3 = spawnEnemy(140, 60, 55, 0, 2)
        tutorialEnemies.push(e1)
        tutorialEnemies.push(e2)
        tutorialEnemies.push(e3)
    }
}

function cleanTutorialEnemies() {
    while (tutorialEnemies.length) {
        let e = tutorialEnemies.pop()
        if (e) {
            e.destroy()
        }
    }
}

function cleanTutorial() {
    cleanTutorialText()
    cleanTutorialEnemies()
    tutorialGoal = destroyIfExists(tutorialGoal)
    menuHint = destroyIfExists(menuHint)
    menuHint2 = destroyIfExists(menuHint2)
    tutorialComplete = false
    sprites.destroyAllSpritesOfKind(SpriteKind.Projectile)
}

function cleanTutorialText() {
    while (tutorialText.length) {
        let t = tutorialText.pop()
        if (t) {
            sprites.destroy(t)
        }
    }
}

function makeKeyImage(): Image {
    let k = image.create(8, 8)
    k.fillRect(2, 0, 4, 2, 2)
    k.fillRect(0, 2, 6, 2, 2)
    k.fillRect(6, 4, 2, 4, 5)
    k.fillRect(6, 7, 2, 1, 2)
    return k
}

function getTutorialBackground(room: number): Image {
    let m = image.create(SCREEN_WIDTH, SCREEN_HEIGHT)
    m.fill(1)
    m.drawRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT, 6)
    m.drawRect(3, 3, SCREEN_WIDTH - 6, SCREEN_HEIGHT - 6, 6)
    if (room < 2) {
        m.drawLine(157, 50, 159, 70, 15)  // door to next room
    }
    if (room > 0) {
        m.drawLine(0, 50, 2, 70, 15)  // door to previous room
    }
    return m
}

function updateTutorial() {
    // face the way the player is moving
    if (facingright && cyberPacman.vx < 0) {
        cyberPacman.image.flipX()
        facingright = false
    } else if (!facingright && cyberPacman.vx > 0) {
        cyberPacman.image.flipX()
        facingright = true
    }
    // room transitions through doors at screen edges
    if (!tutorialComplete && cyberPacman.x > SCREEN_WIDTH && tutorialRoom < 2) {
        tutorialRoom += 1
        cyberPacman.setPosition(5, 60)
        scene.setBackgroundImage(getTutorialBackground(tutorialRoom))
        updateTutorialText()
        spawnTutorialEnemies()
        if (tutorialGoal) {
            tutorialGoal.destroy()
            tutorialGoal = null
        }
        if (tutorialRoom == 2) {
            tutorialGoal = sprites.create(makeKeyImage(), SpriteKind.Hud)
            tutorialGoal.setPosition(130, 60)
        }
        return
    }
    if (!tutorialComplete && cyberPacman.x < 0 && tutorialRoom > 0) {
        tutorialRoom -= 1
        cyberPacman.setPosition(SCREEN_WIDTH - 5, 60)
        scene.setBackgroundImage(getTutorialBackground(tutorialRoom))
        updateTutorialText()
        spawnTutorialEnemies()
        if (tutorialGoal) {
            tutorialGoal.destroy()
            tutorialGoal = null
        }
        if (tutorialRoom == 2) {
            tutorialGoal = sprites.create(makeKeyImage(), SpriteKind.Hud)
            tutorialGoal.setPosition(130, 60)
        }
        return
    }
    // grab the red key to complete the tutorial (only in final room)
    if (!tutorialComplete && tutorialGoal && isClose(cyberPacman, tutorialGoal, 10)) {
        tutorialComplete = true
        tutorialGoal.destroy()
        tutorialGoal = null
        updateTutorialText()
    }
    // tutorial enemies chase the player
    for (let e of tutorialEnemies) {
        if (e) {
            e.follow(cyberPacman, e.data.speed || 40)
        }
    }
    // keep player inside the current tutorial room
    cyberPacman.x = Math.constrain(cyberPacman.x, 0, SCREEN_WIDTH)
    cyberPacman.y = Math.constrain(cyberPacman.y, 0, SCREEN_HEIGHT)
    // clean up stray practice shots
    for (let p of sprites.allOfKind(SpriteKind.Projectile)) {
        if (p.x < -20 || p.x > SCREEN_WIDTH + 20 || p.y < -20 || p.y > SCREEN_HEIGHT + 20) {
            p.destroy()
        }
    }
}

function leaveTutorialToGame() {
    cleanTutorial()
    startFromMainMenu()
}

function startFromMainMenu() {
    menuTitle = destroyIfExists(menuTitle)
    menuHint = destroyIfExists(menuHint)
    menuHint2 = destroyIfExists(menuHint2)
    cleanUIElements(menuSprites)
    gameplayState = bossActive ? "boss" : "playing"
    // ensure Pac-Man faces right when starting the game
    if (!facingright) {
        cyberPacman.image.flipX()
        facingright = true
    }
    setVisible([pauseButton, cyberPacman, statusbar, leveltext, bossHpText], true)
    minimapSprite.setFlag(SpriteFlag.Invisible, !showMinimap)
    pauseButton.setImage(pauseIcon)
    resumeBoss()
    applyPlayerSpeed()
    loadRoom(currentRoomRow, currentRoomCol, true)
}

function startNewGame() {
    sprites.destroyAllSpritesOfKind(SpriteKind.Follower)
    sprites.destroyAllSpritesOfKind(SpriteKind.BossShot)
    boss = destroyIfExists(boss)
    bossHpText = destroyIfExists(bossHpText)
    bossActive = false
    bossDefeated = false
    resetProgress()
    loadProgress()
    startFromMainMenu()
}

function makeMenuGhost(color: number): Image {
    let g = image.create(10, 9)
    g.fillRect(1, 0, 8, 8, color)
    g.fillRect(0, 2, 10, 5, color)
    g.fillRect(2, 2, 2, 2, 1)
    g.fillRect(6, 2, 2, 2, 1)
    g.fillRect(3, 3, 1, 1, 15)
    g.fillRect(7, 3, 1, 1, 15)
    g.setPixel(1, 8, color)
    g.setPixel(4, 8, color)
    g.setPixel(7, 8, color)
    return g
}

function makeMenuPac(): Image {
    let p = image.create(11, 11)
    for (let yy = 0; yy < 11; yy++) {
        for (let xx = 0; xx < 11; xx++) {
            let dx = xx - 5
            let dy = yy - 5
            if (dx * dx + dy * dy <= 25) {
                p.setPixel(xx, yy, 4)
            }
        }
    }
    for (let xx = 6; xx < 11; xx++) {
        let h = xx - 5
        for (let yy = 5 - h; yy <= 5 + h; yy++) {
            if (yy >= 0 && yy < 11) {
                p.setPixel(xx, yy, 0)
            }
        }
    }
    return p
}

function drawMenuGrid(m: Image) {
    m.fill(1)
    for (let gx = 8; gx < SCREEN_WIDTH; gx += 16) {
        m.drawLine(gx, 0, gx, SCREEN_HEIGHT, 13)
    }
    for (let gy = 8; gy < SCREEN_HEIGHT; gy += 16) {
        m.drawLine(0, gy, SCREEN_WIDTH, gy, 13)
    }
    m.fillRect(0, 0, SCREEN_WIDTH, 3, 9)
    m.fillRect(0, SCREEN_HEIGHT - 3, SCREEN_WIDTH, 3, 9)
    m.drawRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT, 9)
}

function drawMainMenuBackground(): Image {
    let m = image.create(SCREEN_WIDTH, SCREEN_HEIGHT)
    drawMenuGrid(m)
    for (let dx = 10; dx < SCREEN_WIDTH - 4; dx += 14) {
        m.fillRect(dx, 34, 2, 2, 4)
    }
    m.drawLine(16, 40, SCREEN_WIDTH - 16, 40, 9)
    fancyText.draw("ESCAPE THE DUNGEON", m, 22, 22, 0, 9, fancyText.tiny_4)
    fancyText.draw("GOAL: FIREWALL TO BOSS", m, 10, 84, 0, 2, fancyText.tiny_4)
    m.drawTransparentImage(makeMenuPac(), 6, 6)
    m.drawTransparentImage(makeMenuGhost(2), 137, 6)
    m.drawTransparentImage(makeMenuGhost(6), 149, 10)
    return m
}

function drawHowToPlayBackground(): Image {
    let m = image.create(SCREEN_WIDTH, SCREEN_HEIGHT)
    drawMenuGrid(m)
    fancyText.draw("MOVE: ARROWS", m, 7, 30, 0, 15, fancyText.tiny_4)
    fancyText.draw("FIRE: SPACE/A", m, 7, 39, 0, 15, fancyText.tiny_4)
    fancyText.draw("BACK: ENTER  SKILLS: K", m, 7, 48, 0, 15, fancyText.tiny_4)
    fancyText.draw("GET THE RED KEY IN", m, 7, 60, 0, 2, fancyText.tiny_4)
    fancyText.draw("FIREWALL, THEN BEAT", m, 7, 69, 0, 2, fancyText.tiny_4)
    fancyText.draw("THE BOSS.", m, 7, 78, 0, 2, fancyText.tiny_4)
    fancyText.draw("DRONE & GHOST WERE", m, 7, 88, 0, 15, fancyText.tiny_4)
    fancyText.draw("PAC-MAN'S OLD FRIENDS.", m, 7, 97, 0, 15, fancyText.tiny_4)
    fancyText.draw("BIG FIGHT. ALL EXPELLED.", m, 7, 106, 0, 15, fancyText.tiny_4)
    return m
}

function isMenuOrMinigame(): boolean {
    const menuStates: GameplayState[] = ["debug", "skill", "main", "howto", "pause", "minigame", "secret"]
    return menuStates.indexOf(gameplayState) !== -1 || minigameActive != ""
}
function destroyIfExists(s: Sprite): null {
    if (s) {
        sprites.destroy(s)
    }
    return null
}
function tryMoveRoom(dRow: number, dCol: number, doorBit: number, inDoor: boolean, spawnX: number, spawnY: number) {
    let targetRow = currentRoomRow + dRow
    let targetCol = currentRoomCol + dCol
    let insideBossArena = isBossCell(currentRoomRow, currentRoomCol) && isBossCell(targetRow, targetCol)

    let inBounds = targetRow >= 0 && targetRow < GRID_SIZE && targetCol >= 0 && targetCol < GRID_SIZE
    let canPass = (!bossActive || insideBossArena) && !roomIsBossLocked(targetRow, targetCol) && (insideBossArena || inDoor) && (roomBitValue & doorBit) != 0

    if (inBounds && canPass) {
        currentRoomRow = targetRow
        currentRoomCol = targetCol
        cyberPacman.setPosition(spawnX, spawnY)
        loadRoom(currentRoomRow, currentRoomCol, true)
    } else {
        cyberPacman.x = Math.constrain(cyberPacman.x, 0, SCREEN_WIDTH)
        cyberPacman.y = Math.constrain(cyberPacman.y, 0, SCREEN_HEIGHT)
    }
}
function handleNavigation(dir: number) {
    if ((gameplayState == "debug" || gameplayState == "secret" || gameplayState == "main") && !mapExitPrompt && activeMenuItems.length > 0) {
        menuSelection = (menuSelection + dir + activeMenuItems.length) % activeMenuItems.length
        renderMenuOptions()
    }
}

function menuConfirm() {
    if (gameplayState == "howto") {
        openMainMenu()
        return
    }
    if (mapExitPrompt) {
        closeMenu()
    } else if (menuSelection >= 0 && menuSelection < activeMenuItems.length) {
        activeMenuItems[menuSelection].action()
    }
}

browserEvents.Enter.onEvent(browserEvents.KeyEvent.Pressed, function () {
    if (gameplayState == "debug" || gameplayState == "secret" || gameplayState == "main" || gameplayState == "howto") {
        if (gameplayState == "howto") {
            if (tutorialComplete) {
                leaveTutorialToGame()
            } else {
                openMainMenu()
            }
            return
        }
        menuConfirm()
    }
})

browserEvents.Comma.onEvent(browserEvents.KeyEvent.Pressed, function () {
    if (gameplayState == "howto") {
        openMainMenu()
    } else if (gameplayState == "debug" || gameplayState == "secret") {
        closeMenu()
    } else if (minigameActive != "") {
        endMinigame(false)
    }
})

function checkSecretCode(letter: string) {
    if (isGameplayPaused()) {
        return
    }
    secretBuffer = (secretBuffer + letter).substr(-6)
    if (secretBuffer == "secret") {
        secretBuffer = ""
        openMenu("secret", "SECRET DEBUG", secretMenuItems, 15, 2, 1, 5)
    }
}


let dungeonGrid = [
    [
        2,
        14,
        10,
        14,
        14,
        12,
        2,
        14,
        12,
        4
    ],
    [
        6,
        11,
        12,
        5,
        5,
        3,
        10,
        9,
        3,
        13
    ],
    [
        7,
        8,
        5,
        1,
        5,
        4,
        6,
        14,
        8,
        5
    ],
    [
        7,
        12,
        3,
        10,
        9,
        7,
        9,
        3,
        10,
        9
    ],
    [
        5,
        7,
        10,
        12,
        4,
        7,
        12,
        6,
        14,
        8
    ],
    [
        1,
        5,
        4,
        5,
        7,
        9,
        5,
        5,
        3,
        12
    ],
    [
        6,
        9,
        5,
        5,
        3,
        12,
        7,
        9,
        2,
        9
    ],
    [
        5,
        2,
        11,
        11,
        10,
        13,
        5,
        6,
        14,
        12
    ],
    [
        7,
        10,
        12,
        6,
        12,
        3,
        15,
        15,
        15,
        13
    ],
    [
        3,
        8,
        3,
        9,
        3,
        10,
        9,
        3,
        11,
        9
    ]
]
type GameplayState = "playing" | "minigame" | "debug" | "pause" | "skill" | "boss" | "main" | "howto" | "secret";
let gameplayState: GameplayState = "playing";
namespace SpriteKind {
    export const Follower = SpriteKind.create()
    export const Hud = SpriteKind.create()
    export const popuptext = SpriteKind.create()
    export const minigameSprites = SpriteKind.create()
    export const minigameHud = SpriteKind.create()
    export const SkillNodes = SpriteKind.create()
    export const Boss = SpriteKind.create()
    export const BossShot = SpriteKind.create()
}
interface SkillNode {
    name: string
    desc: string
    cost: number
    req: number
    x: number
    y: number
    unlocked: boolean
}
let skillEffects: (() => void)[] = [
    () => SPEED += 25,
    () => laser_cooldown = Math.max(60, laser_cooldown - 80),
    () => laserPierceCount = 2,
    () => ghostStepCharges += 1,
    () => xpMultiplier += 1,
    () => firewallSequenceDelay += 120,
    () => arenaBoostLevel += 1,
    () => laser_cooldown = Math.max(60, laser_cooldown - 40),
    () => ghostStepCharges += 1,
    () => xpMultiplier += 1,
    () => firewallSequenceDelay += 80,
    () => arenaBoostLevel += 1
]
function applySkillEffect(index: number) {
    skillEffects[index]()
    saveXP()
}
let skillNodeImgs = [11, 9, 5, 7].map(c => firewallNodeImage(c))
function setVisible(list: Sprite[], visible: boolean) {
    for (let s of list) {
        if (s) {
            s.setFlag(SpriteFlag.Invisible, !visible)
        }
    }
}
function makeHudText(text: string, x: number, y: number, color: number, kind: number, font: fancyText.BaseFont = fancyText.bold_sans_7, scale: number = 0.5): fancyText.TextSprite {
    let t = fancyText.create(text, 0, color, font)
    t.setKind(kind)
    t.setPosition(x, y)
    t.setScale(scale)
    return t
}
function firewallNodeImage(color: number): Image {
    let node = image.create(7, 7)
    node.drawLine(1, 0, 5, 0, 15)
    node.drawLine(1, 6, 5, 6, 15)
    node.drawLine(0, 1, 0, 5, 15)
    node.drawLine(6, 1, 6, 5, 15)
    node.fillRect(1, 1, 5, 5, color)
    return node
}
let pauseIcon = img`
    . . . . . . . . . . . . . . . . 
    . . . . . . . . . . . . . . . . 
    . . . f f f . . . f f f . . . . 
    . . . f f f . . . f f f . . . . 
    . . . f f f . . . f f f . . . . 
    . . . f f f . . . f f f . . . . 
    . . . f f f . . . f f f . . . . 
    . . . f f f . . . f f f . . . . 
    . . . f f f . . . f f f . . . . 
    . . . f f f . . . f f f . . . . 
    . . . f f f . . . f f f . . . . 
    . . . f f f . . . f f f . . . . 
    . . . f f f . . . f f f . . . . 
    . . . . . . . . . . . . . . . . 
    . . . . . . . . . . . . . . . . 
    . . . . . . . . . . . . . . . . 
    `
let debugIcon = img`
    . . . . . . . . . . . . . . . . 
    . . . . . . . . . . . . . . . . 
    . . . f . . . . . . . . . . . . 
    . . . f f f . . . . . . . . . . 
    . . . f f f f f . . . . . . . . 
    . . . f f f f f f f . . . . . . 
    . . . f f f f f f f f . . . . . 
    . . . f f f f f f f f f . . . . 
    . . . f f f f f f f f . . . . . 
    . . . f f f f f f . . . . . . . 
    . . . f f f f . . . . . . . . . 
    . . . f f f . . . . . . . . . . 
    . . . f . . . . . . . . . . . . 
    . . . . . . . . . . . . . . . . 
    . . . . . . . . . . . . . . . . 
    . . . . . . . . . . . . . . . . 
    `
let skills: SkillNode[] = [
    { name: "Overclock", desc: "Faster movement", cost: 1, req: -1, x: 12, y: 26, unlocked: false },
    { name: "Rapid Fire", desc: "Faster laser fire", cost: 2, req: 0, x: 48, y: 26, unlocked: false },
    { name: "Piercing Laser", desc: "Hits up to 3", cost: 3, req: 1, x: 84, y: 26, unlocked: false },
    { name: "Ghost Step", desc: "Survive one hit", cost: 2, req: 0, x: 12, y: 50, unlocked: false },
    { name: "Data Leech", desc: "Double XP", cost: 2, req: 0, x: 84, y: 50, unlocked: false },
    { name: "Firewall Hacker", desc: "Slower sequences", cost: 3, req: 3, x: 12, y: 74, unlocked: false },
    { name: "Arena Ready", desc: "Boss zone speed/fire", cost: 4, req: 2, x: 120, y: 50, unlocked: false },
    { name: "Quick Charge", desc: "Even faster laser", cost: 3, req: 2, x: 120, y: 26, unlocked: false },
    { name: "Backup Shield", desc: "+1 hit saved", cost: 3, req: 3, x: 48, y: 50, unlocked: false },
    { name: "XP Magnet", desc: "Even more XP", cost: 4, req: 4, x: 84, y: 74, unlocked: false },
    { name: "Firewall Master", desc: "Much slower nodes", cost: 4, req: 5, x: 48, y: 74, unlocked: false },
    { name: "Boss Breaker", desc: "Stronger boss boost", cost: 5, req: 6, x: 120, y: 74, unlocked: false }
]
let laserPierceCount = 0
let ghostStepCharges = 0
let playerGraceUntil = 0
let xpMultiplier = 1
let firewallSequenceDelay = 180
let arenaBoostLevel = 0
let boss: Sprite = null
let bossHpText: fancyText.TextSprite = null
let bossActive = false
let bossDefeated = false
let bossHP = 0
let BOSS_MAX_HP = 8
let DRONE_BOSS_MAX_HP = 12
let bossPhase = 0
let bossMaxHP = 12
let bossNextShotAt = 0
let bossNextMinionAt = 0
let bossDamageGuardUntil = 0
let bossDodgeUntil = 0
let bossNextDodgeAt = 0
let bossDodgeDirX = 0
let bossDodgeDirY = 0
function renderSkillTree(background: Image) {
    let canvas = background.clone()
    fancyText.draw("SP: " + skillpoints, canvas, 4, 4, 0, 15, fancyText.tiny_4)
    if (hoveredSkillIndex != -1) {
        let s = skills[hoveredSkillIndex]
        let boxHeight = 26
        let boxY = SCREEN_HEIGHT - boxHeight
        canvas.fillRect(0, boxY, SCREEN_WIDTH, boxHeight, 15) // Black box
        canvas.drawRect(0, boxY, SCREEN_WIDTH, boxHeight, 1)  // White border
        fancyText.draw(s.name + " (" + s.cost + " SP)", canvas, 4, boxY + 3, SCREEN_WIDTH - 8, 1, fancyText.tiny_4)
        fancyText.draw(s.desc, canvas, 4, boxY + 14, SCREEN_WIDTH - 8, 5, fancyText.tiny_4)
    }

    for (const skill of skills) {
        if (skill.req != -1) {
            let parent = skills[skill.req]
            canvas.drawLine(skill.x + 4, skill.y + 4, parent.x + 4, parent.y + 4, 15)
        }
    }
    for (const skill of skills) {
        let requirementMet = skill.req == -1 || skills[skill.req].unlocked
        if (!skill.unlocked) {
            if (skillpoints >= skill.cost && requirementMet) {
                canvas.drawTransparentImage(skillNodeImgs[1], skill.x, skill.y)
            }
            else if (skillpoints < skill.cost && requirementMet) {
                canvas.drawTransparentImage(skillNodeImgs[2], skill.x, skill.y)
            }
            else if (!requirementMet) {
                canvas.drawTransparentImage(skillNodeImgs[0], skill.x, skill.y)
            }
        }
        else {
            canvas.drawTransparentImage(skillNodeImgs[3], skill.x, skill.y)
        }
    }
    scene.setBackgroundImage(canvas)
}
let skillTreePlayerX: number
let skillTreePlayerY: number
function openSkillTree() {
    if (isGameplayPaused()) {
        return
    }
    gameplayState = "skill"
    pauseAllEnemies()
    pauseBoss()

    skillTreePlayerX = cyberPacman.x
    skillTreePlayerY = cyberPacman.y
    controller.moveSprite(cyberPacman, 0, 0)

    coordsText = destroyIfExists(coordsText)
    if (popup1 && fancyText.getText(popup1) == "(A)") {
        popup1.setFlag(SpriteFlag.Invisible, true)
        popup1hidden = true
        saveSettings()
    }
    setVisible([cyberPacman, minimapSprite, console1, statusbar, leveltext, pauseButton, boss, bossHpText], false)

    bg = image.create(SCREEN_WIDTH, SCREEN_HEIGHT)
    bg.fill(1)
    scene.setBackgroundImage(bg)
    renderSkillTree(bg)
}

function closeSkillTree() {
    restoreGameplayState("skilltree")
}
function currentPlayerSpeed(): number {
    if (arenaBoostLevel > 0 && isBossCell(currentRoomRow, currentRoomCol)) {
        return SPEED + 25 * arenaBoostLevel
    }
    return SPEED
}
function currentLaserCooldown(): number {
    if (arenaBoostLevel > 0 && isBossCell(currentRoomRow, currentRoomCol)) {
        return Math.max(50, laser_cooldown - 75 * arenaBoostLevel)
    }
    return laser_cooldown
}
function applyPlayerSpeed() {
    controller.moveSprite(cyberPacman, currentPlayerSpeed(), currentPlayerSpeed())
}
let ghostBossImage: Image = null
function makeBossImage(): Image {
    if (!ghostBossImage) {
        ghostBossImage = img`
        .............6666666ffffffffffffffffffff6666666..............
        ...........66666fffffffffffffffffffffffffffff66666...........
        ...........66666fffffffffffffffffffffffffffff66666...........
        ........66666ffffffffffffffffffffffffffffffffff66666.........
        ........66666ffffffffffffffffffffffffffffffffff66666.........
        ......66666fffffffffffffffffffffffffffffffffffffff66666......
        ......66666fffffffffffffffffffffffffffffffffffffff66666......
        ...66666ffffffffffffffffffffffffffffffffffffffffffff66666....
        ...66666ffffffffffffffffffffffffffffffffffffffffffff66666....
        ...666fffffffffffffffffffffffffffffffffffffffffffffffff66....
        ...666fffffffffffffffffffffffffffffffffffffffffffffffff66....
        ...666fffffffffffffffffffffffffffffffffffffffffffffffff66....
        .66666fffffff222222222ffffffffffffffff222222222ffffffff6666..
        .66666fffffff222222222ffffffffffffffff222222222ffffffff6666..
        .66ffffffff222222222222222fffffffff222222222222222fffffff66..
        .66ffffffff222222222222222fffffffff222222222222222fffffff66..
        666ffffffff222226666222222fffffffff222226666622222fffffff6666
        666ffffffff222226666222222fffffffff222226666622222fffffff6666
        6ffffffffff222226666222222fffffffff222226666622222fffffffff66
        6ffffffffff222226666222222fffffffff222226666622222fffffffff66
        6ffffffffff222222222222222fffffffff222222222222222fffffffff66
        6ffffffffff222222222222222fffffffff222222222222222fffffffff66
        6ffffffffffff222222222ffffffffffffffff222222222ffffffffffff66
        6ffffffffffff222222222ffffffffffffffff222222222ffffffffffff66
        6ffffffffffff222222222ffffffffffffffff222222222ffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        6ffffffffffffffffffffffffffffffffffffffffffffffffffffffffff66
        666ffffffffffffffffffffffffffffffffffffffffffffffffffffff6666
        666ffffffffffffffffffffffffffffffffffffffffffffffffffffff6666
        .66ffffffff66666ffffffffff6666ffffffffff66666ffffffffff6666..
        .66ffffffff66666ffffffffff6666ffffffffff66666ffffffffff6666..
        .66666fffff6666666ffffffff666666ffffffff6666666ffffffff66....
        .66666fffff6666666ffffffff666666ffffffff6666666ffffffff66....
        ...666fffff66...66ffffffff66..66ffffffff66...66fffff66666....
        ...666fffff666..66ffffffff66..66ffffffff66..666fffff66666....
        ...6666666666...666666666666..666666666666...6666666666......
        `
    }
    return ghostBossImage
}

let droneEnemyImage: Image = null
function makeDroneImage(): Image {
    if (!droneEnemyImage) {
        droneEnemyImage = img`
        fffffffff666666.......6666fffffff6666.......666666fffffffff6.
        fffffffff666666.......6666fffffff6666.......666666fffffffff6.
        ffff2222fff666666...6666ffff222ffff6666...666666fff2222ffff6.
        ffff2222fff666666...6666ffff222ffff6666...666666fff2222ffff6.
        ff222266222ff666666666ffff2222222ffff666666666ff222662222ff6.
        ff222266222ff666666666ffff2222222ffff666666666ff222662222ff6.
        ff22666662222ffff66fffff22226662222fffff66ffff22226666622ff6.
        ff22666662222ffff66fffff22226662222fffff66ffff22226666622ff6.
        ff2266ff62222fffffffff222266fff662222fffffffff22226ff6622ff6.
        ff2266ff62222fffffffff222266fff662222fffffffff22226ff6622ff6.
        ff2266ff62222fffffffff222266fff662222fffffffff22226ff6622ff6.
        ff2266ff62222fffffffff222266fff662222fffffffff22226ff6622ff6.
        ff222266222fffffffffff222222666222222fffffffffff222662222ff6.
        ff222266222fffffffffff222222666222222fffffffffff222662222ff6.
        ffff2222ffffffffffffffff22222222222ffffffffffffffff2222ffff6.
        ffff2222ffffffffffffffff22222222222ffffffffffffffff2222ffff6.
        ffffffffffffffffffffffffff2222222ffffffffffffffffffffffffff6.
        ffffffffffffffffffffffffff2222222ffffffffffffffffffffffffff6.
        66ffffffffffffffffffffffffff111ffffffffffffffffffffffffff666.
        66ffffffffffffffffffffffffff111ffffffffffffffffffffffffff666.
        6666ffffffffffffffffffffffff111ffffffffffffffffffffffff6666..
        6666ffffffffffffffffffffffff111ffffffffffffffffffffffff6666..
        ..6666fffffffffffffffffffffffffffffffffffffffffffffff6666....
        ..6666fffffffffffffffffffffffffffffffffffffffffffffff6666....
        ....66666fffffffffffffffffffffffffffffffffffffffff66666......
        ....66666fffffffffffffffffffffffffffffffffffffffff66666......
        ......666fffffffffffffffffff222fffffffffffffffffff666........
        ......666fffffffffffffffffff222fffffffffffffffffff666........
        ......66ffffffffffffffffffff222ffffffffffffffffffff66........
        ....6666ffffffffffffffffffff222ffffffffffffffffffff6666......
        ....6666ffffffffffffffffffff222ffffffffffffffffffff6666......
        ..6666ffffffffffffffffffffff222ffffffffffffffffffffff6666....
        ..6666ffffffffffffffffffffff222ffffffffffffffffffffff6666....
        6666ffffffffffffffffffffffff222ffffffffffffffffffffffff6666..
        6666ffffffffffffffffffffffff222ffffffffffffffffffffffff6666..
        66fffffffffffffffffffffffffffffffffffffffffffffffffffffff666.
        66fffffffffffffffffffffffffffffffffffffffffffffffffffffff666.
        fffffffffffffffffffffffffffffffffffffffffffffffffffffffffff6.
        fffffffffffffffffffffffffffffffffffffffffffffffffffffffffff6.
        ffffffffffffffffffffffff66666666666ffffffffffffffffffffffff6.
        ffffffffffffffffffffffff66666666666ffffffffffffffffffffffff6.
        66ffffffffffffffffffff6666fffffff6666ffffffffffffffffffff666.
        66ffffffffffffffffffff6666fffffff6666ffffffffffffffffffff666.
        6666ffffffffffffffff6666fffffffffff6666ffffffffffffffff6666..
        6666ffffffffffffffff6666fffffffffff6666ffffffffffffffff6666..
        ..666666fffffffffff666fffffffffffffff666fffffffffff666666....
        ..666666fffffffffff666fffffffffffffff666fffffffffff666666....
        ......66666ffffff666fffffffffffffffffff666ffffff66666........
        ......66666ffffff666fffffffffffffffffff666ffffff66666........
        .........6666666666fffffffffffffffffffff6666666666...........
        .........6666666666fffffffffffffffffffff6666666666...........
        ...............66fffffffffffffffffffffffff66.................
        ...............66fffffffffffffffffffffffff66.................
        ...............6666fffffffffffffffffffff6666.................
        ...............6666fffffffffffffffffffff6666.................
        .................66666fffffffffffffff66666...................
        .................66666fffffffffffffff66666...................
        ....................6666666666666666666......................
        ....................6666666666666666666......................
        ..........................6666666............................
        .............................................................
        `
    }
    return droneEnemyImage
}

let miniDroneImage: Image = null
function makeMiniDroneImage(): Image {
    if (!miniDroneImage) {
        miniDroneImage = makeDroneImage().clone()
        miniDroneImage.replace(2, 8)
    }
    return miniDroneImage
}

let bossShotImage: Image = null
function makeBossShotImage(): Image {
    if (!bossShotImage) {
        bossShotImage = img`
            . 7 7 7 .
            7 1 1 1 7
            7 1 8 1 7
            7 1 1 1 7
            . 7 7 7 .
            `
    }
    return bossShotImage
}

function bossLabel(): string {
    return bossPhase == 2 ? "DRONE" : "GHOST"
}

function destroyBossMinions() {
    for (let enemy of sprites.allOfKind(SpriteKind.Follower)) {
        if (enemy && enemy.data.isBossMinion) {
            sprites.destroy(enemy)
        }
    }
}

function spawnBossMinions(count: number) {
    for (let i = 0; i < count; i++) {
        let mx = (i % 2 == 0) ? 20 : SCREEN_WIDTH - 20
        let my = (Math.floor(i / 2) % 2 == 0) ? 20 : SCREEN_HEIGHT - 20
        let minion = spawnEnemy(mx, my, 52, currentRoomRow, currentRoomCol)
        minion.data.isBossMinion = true
    }
}

function startBossFight() {
    if (bossActive || bossDefeated) {
        return
    }
    gameplayState = "boss"
    bossActive = true
    bossPhase = 1
    bossMaxHP = BOSS_MAX_HP
    bossHP = bossMaxHP
    sprites.destroyAllSpritesOfKind(SpriteKind.BossShot)
    destroyBossMinions()
    boss = sprites.create(makeBossImage(), SpriteKind.Boss)
    boss.setScale(0.3, ScaleAnchor.Middle)
    boss.setPosition(80, 85)
    bossHpText = makeHudText("GHOST HP: " + bossHP + "/" + bossMaxHP, 80, 8, 15, SpriteKind.Hud)
    bossNextShotAt = game.runtime() + 1500
    bossDamageGuardUntil = game.runtime() + 900
    bossNextDodgeAt = game.runtime() + 2000
}
function pauseBoss() {
    if (!bossActive || !boss) {
        return
    }
    boss.unfollow()
    boss.setVelocity(0, 0)
    boss.setFlag(SpriteFlag.Invisible, true)
    if (bossHpText) {
        bossHpText.setFlag(SpriteFlag.Invisible, true)
    }
    sprites.destroyAllSpritesOfKind(SpriteKind.BossShot)
}
function resumeBoss() {
    if (!bossActive || !boss) {
        return
    }
    boss.setFlag(SpriteFlag.Invisible, false)
    if (bossHpText) {
        bossHpText.setFlag(SpriteFlag.Invisible, false)
    }
}
function damageBoss(amount: number) {
    if (!bossActive || bossDefeated || game.runtime() < bossDamageGuardUntil) {
        return
    }
    bossHP -= amount
    if (bossHP < 0) {
        bossHP = 0
    }
    // reactive dodge when hit
    if (bossActive && boss && Math.randomRange(0, 100) < 40) {
        bossDodgeUntil = game.runtime() + 900
        let dx = boss.x - cyberPacman.x
        let dy = boss.y - cyberPacman.y
        let dist = Math.sqrt(dx * dx + dy * dy)
        if (dist > 0) {
            bossDodgeDirX = dx / dist
            bossDodgeDirY = dy / dist
        } else {
            bossDodgeDirX = Math.randomRange(-10, 10) / 10
            bossDodgeDirY = Math.randomRange(-10, 10) / 10
        }
    }
    if (bossHpText) {
        fancyText.setText(bossHpText, bossLabel() + " HP: " + bossHP + "/" + bossMaxHP)
    }
    if (bossHP == 0) {
        if (bossPhase == 1) {
            startDroneBossPhase()
        } else {
            defeatBoss()
        }
    }
}
function startDroneBossPhase() {
    bossPhase = 2
    bossMaxHP = DRONE_BOSS_MAX_HP
    bossHP = bossMaxHP
    sprites.destroyAllSpritesOfKind(SpriteKind.BossShot)
    boss = destroyIfExists(boss)
    destroyBossMinions()
    boss = sprites.create(makeDroneImage(), SpriteKind.Boss)
    boss.setScale(0.45, ScaleAnchor.Middle)
    boss.setPosition(80, 55)
    if (bossHpText) {
        fancyText.setText(bossHpText, "DRONE HP: " + bossHP + "/" + bossMaxHP)
    }
    let banner = makeHudText("DRONE BOSS ONLINE", 80, 55, 15, SpriteKind.Hud)
    control.runInBackground(function () {
        pause(1100)
        banner = destroyIfExists(banner)
    })
    bossNextShotAt = game.runtime() + 1800
    bossNextMinionAt = game.runtime() + 4000
    bossDamageGuardUntil = game.runtime() + 1400
    bossNextDodgeAt = game.runtime() + 2000
    playerGraceUntil = game.runtime() + 1800
    spawnBossMinions(2)
}
function defeatBoss() {
    bossActive = false
    bossDefeated = true
    bossPhase = 0
    sprites.destroyAllSpritesOfKind(SpriteKind.BossShot)
    destroyBossMinions()
    boss = destroyIfExists(boss)
    bossHpText = destroyIfExists(bossHpText)
    game.splash("BOSS DEFEATED")
    resetProgress()
    game.over(true)
}
function fireBossSpread(dx: number, dy: number, count: number, spread: number, speed: number) {
    let base = Math.atan2(dy, dx)
    let start = base - spread * (count - 1) / 2
    for (let i = 0; i < count; i++) {
        let angle = start + spread * i
        let shot = sprites.createProjectileFromSprite(makeBossShotImage(), boss, Math.cos(angle) * speed, Math.sin(angle) * speed)
        shot.setKind(SpriteKind.BossShot)
    }
}
function updateBoss() {
    if (!bossActive || !boss || gameOverTriggered || isGameplayPaused()) {
        return
    }
    let missing = bossMaxHP - bossHP
    let bossSpeed = bossPhase == 2 ? 55 + missing * 2 : 45 + missing * 3

    // periodically decide to dodge away from the player
    if (game.runtime() >= bossNextDodgeAt && game.runtime() >= bossDodgeUntil) {
        let dodgeChance = bossPhase == 2 ? 20 : 15
        if (Math.randomRange(0, 100) < dodgeChance) {
            bossDodgeUntil = game.runtime() + 1000
            let dx = boss.x - cyberPacman.x
            let dy = boss.y - cyberPacman.y
            let dist = Math.sqrt(dx * dx + dy * dy)
            if (dist > 0) {
                bossDodgeDirX = dx / dist
                bossDodgeDirY = dy / dist
            } else {
                bossDodgeDirX = Math.randomRange(-10, 10) / 10
                bossDodgeDirY = Math.randomRange(-10, 10) / 10
            }
        }
        bossNextDodgeAt = game.runtime() + 2000
    }

    if (game.runtime() < bossDodgeUntil) {
        // dodge: move away from the player (or in the picked strafe direction)
        let dodgeSpeed = bossSpeed * 1.4
        boss.setVelocity(bossDodgeDirX * dodgeSpeed, bossDodgeDirY * dodgeSpeed)
    } else {
        boss.follow(cyberPacman, bossSpeed)
    }
    if (boss.x < 12) {
        boss.x = 12
    }
    if (boss.x > SCREEN_WIDTH - 12) {
        boss.x = SCREEN_WIDTH - 12
    }
    if (boss.y < 12) {
        boss.y = 12
    }
    if (boss.y > SCREEN_HEIGHT - 12) {
        boss.y = SCREEN_HEIGHT - 12
    }
    if (bossPhase == 2 && game.runtime() >= bossNextMinionAt) {
        let minionCount = 0
        for (let enemy of sprites.allOfKind(SpriteKind.Follower)) {
            if (enemy && enemy.data.isBossMinion) {
                minionCount += 1
            }
        }
        if (minionCount < 2) {
            spawnBossMinions(1)
        }
        bossNextMinionAt = game.runtime() + 12000
    }
    if (game.runtime() >= bossNextShotAt) {
        let shotDX = cyberPacman.x - boss.x
        let shotDY = cyberPacman.y - boss.y
        let shotDist = Math.sqrt(shotDX * shotDX + shotDY * shotDY)
        if (shotDist > 0) {
            let dx = shotDX / shotDist
            let dy = shotDY / shotDist
            if (bossPhase == 2) {
                fireBossSpread(dx, dy, 3, 0.20, 105)
                bossNextShotAt = game.runtime() + Math.max(650, 1100 - missing * 40)
            } else {
                let shots = missing >= 8 ? 3 : (missing >= 4 ? 2 : 1)
                fireBossSpread(dx, dy, shots, 0.16, 95)
                bossNextShotAt = game.runtime() + Math.max(700, 1400 - missing * 50)
            }
        }
    }
}
function hitPlayer(attacker: Sprite) {
    if (gameOverTriggered || game.runtime() < playerGraceUntil) {
        return
    }
    if (ghostStepCharges > 0) {
        ghostStepCharges -= 1
        saveXP() 
        playerGraceUntil = game.runtime() + 1500
        if (attacker && attacker.kind() != SpriteKind.Boss) {
            sprites.destroy(attacker)
        }
        return
    }
    gameOverTriggered = true
    resetProgress()
    game.over(false)
}

let showMinimap = true
function playFirewallSequence(withCountdown: boolean) {
    acceptingFirewallInput = false
    firewallInputIndex = 0
    sequence2 = currentFirewallSequence()
    control.runInBackground(function () {
        if (withCountdown) {
            const countdown = makeHudText("Starting in: 3", 80, 10, 15, SpriteKind.minigameHud)
            for (let count2 = 3; count2 >= 1; count2--) {
                if (minigameActive != "firewall") {
                    return
                }
                fancyText.setText(countdown, `Starting in: ${count2}`)
                pause(1000)
            }
            if (minigameActive != "firewall") {
                return
            }
            fancyText.setText(countdown, "GO!")
            pause(400)
            sprites.destroy(countdown)
        } else {
            const roundText = makeHudText(`ROUND ${firewallRound}`, 80, 10, 15, SpriteKind.minigameHud)
            pause(800)
            if (minigameActive != "firewall") {
                return
            }
            sprites.destroy(roundText)
        }
        resetFirewallNodes()
        for (let idx of sequence2) {
            if (minigameActive != "firewall") {
                return
            }
            const t = Math.floor(idx / 3)
            const e = idx % 3
            nodelist[t][e].setImage(sequencenode.image)
            pause(firewallSequenceDelay)
            if (minigameActive != "firewall") {
                return
            }
            nodelist[t][e].setImage(blanknode.image)
            pause(90)
        }
        if (minigameActive == "firewall") {
            acceptingFirewallInput = true
        }
    })
}
function clearMinigameHud() {
    sprites.destroyAllSpritesOfKind(SpriteKind.minigameHud)
}
function startMinigame(kind: string) {
    if (isGameplayPaused()) {
        return
    }

    gameplayState = "minigame"
    minigameActive = kind
    minigameReturnX = cyberPacman.x
    minigameReturnY = cyberPacman.y
    pauseAllEnemies()
    pauseBoss()
    controller.moveSprite(cyberPacman, 0, 0)
    setVisible([minimapSprite, pauseButton, statusbar, leveltext, bossHpText], false)
    coordsText = destroyIfExists(coordsText)
    clearMinigameSprites()
    clearMinigameHud()
    if (kind == "firewall") {
        startFirewall()
    }
}
controller.up.onEvent(ControllerButtonEvent.Pressed, function () {
    handleNavigation(-1)
})
function pregenerateRoomTemplates() {
    let templates: Image[] = []
    for (let j = 0; j <= 15; j++) {
        baseImg = image.create(SCREEN_WIDTH, SCREEN_HEIGHT)
        baseImg.fill(1)
        for (let bit = 0; bit <= 3; bit++) {
            if ((j & (1 << bit)) != 0) {
                baseImg = drawDoor(baseImg, bit)
            }
        }
        templates.push(baseImg)
    }
    return templates
}
function pauseAllEnemies() {
    for (let enemy of sprites.allOfKind(SpriteKind.Follower)) {
        enemy.unfollow()
        enemy.setVelocity(0, 0)
        enemy.setFlag(SpriteFlag.Invisible, true)
    }
}
function cleanUIElements(arr: Sprite[]) {
    while (arr.length) {
        item = arr.pop()
        if (item) {
            sprites.destroy(item)
        }
    }
}
function clearMinigameSprites() {
    sprites.destroyAllSpritesOfKind(SpriteKind.minigameSprites)
}

function startFirewall() {
    bg = image.create(SCREEN_WIDTH, SCREEN_HEIGHT)
    bg.fill(6)  // visible cyber-orange instead of dark navy/black
    scene.setBackgroundImage(bg)
    setVisible([cyberPacman, console1, popup1], false)
    console1hidden = true
    popup1hidden = true
    saveSettings()
    blanknode = sprites.create(firewallNodeImage(1), SpriteKind.minigameHud)
    sequencenode = sprites.create(firewallNodeImage(8), SpriteKind.minigameHud)
    correctnode = sprites.create(firewallNodeImage(7), SpriteKind.minigameHud)
    wrongnode = sprites.create(firewallNodeImage(2), SpriteKind.minigameHud)
    setVisible([sequencenode, blanknode, correctnode, wrongnode], false)
    nodelist = []
    for (let row = 0; row <= 2; row++) {
        let rowList: Sprite[] = []
        for (let col = 0; col <= 2; col++) {
            newNode = sprites.create(blanknode.image, SpriteKind.minigameHud)
            newNode.setPosition(50 + col * 30, 30 + row * 30)
            rowList.push(newNode)
        }
        nodelist.push(rowList)
    }
    firewallRound = 1
    round1sequence = makeFirewallSequence(3)
    round2sequence = makeFirewallSequence(4)
    round3sequence = makeFirewallSequence(5)
    playFirewallSequence(true)
}
controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
    if (gameplayState == "main") {
        menuConfirm()
        return
    }
    if (gameplayState == "howto") {
        if (tutorialComplete) {
            leaveTutorialToGame()
        } else {
            let ldx = facingright ? 200 : -200
            let ldy = 0
            if (cyberPacman && Math.abs(cyberPacman.vy) > Math.abs(cyberPacman.vx)) {
                ldx = 0
                ldy = cyberPacman.vy > 0 ? 200 : -200
            } else if (cyberPacman && Math.abs(cyberPacman.vx) > 0) {
                ldx = cyberPacman.vx > 0 ? 200 : -200
            }
            fireLaser(ldx, ldy)
        }
        return
    }
    if (isGameplayPaused()) {
        return
    }
    let ldx = facingright ? 200 : -200
    let ldy = 0
    if (cyberPacman && Math.abs(cyberPacman.vy) > Math.abs(cyberPacman.vx)) {
        ldx = 0
        ldy = cyberPacman.vy > 0 ? 200 : -200
    } else if (cyberPacman && Math.abs(cyberPacman.vx) > 0) {
        ldx = cyberPacman.vx > 0 ? 200 : -200
    }
    fireLaser(ldx, ldy)
})
controller.B.onEvent(ControllerButtonEvent.Pressed, function () {
    if (gameplayState == "main" || gameplayState == "howto") {
        return
    }
    if (isGameplayPaused()) {
        return
    }
    fireLaser(0, -200)
})
let timesincelaser = -200
function fireLaser(dx: number = facingright ? 200 : -200, dy: number = 0) {
    if (game.runtime() - timesincelaser < currentLaserCooldown()) {
        return
    }
    let laserImg: Image
    if (dy != 0) {
        // vertical laser for up/down shots
        laserImg = img`
            . . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . .
            . . . . 2 2 2 2 . . . . . . . .
            . . . . 3 3 3 3 . . . . . . . .
            . . . . 1 1 1 1 . . . . . . . .
            . . . . 1 1 1 1 . . . . . . . .
            . . . . 3 3 3 3 . . . . . . . .
            . . . . 2 2 2 2 . . . . . . . .
            . . . . 2 2 2 2 . . . . . . . .
            . . . . 3 3 3 3 . . . . . . . .
            . . . . 1 1 1 1 . . . . . . . .
            . . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . .
        `
    } else {
        laserImg = img`
            . . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . .
            . . 2 2 2 2 2 2 2 2 2 2 2 2 . .
            . . 3 3 3 3 3 3 3 3 3 3 3 3 . .
            . . 1 1 1 1 1 1 1 1 1 1 1 1 . .
            . . 1 1 1 1 1 1 1 1 1 1 1 1 . .
            . . 3 3 3 3 3 3 3 3 3 3 3 3 . .
            . . 2 2 2 2 2 2 2 2 2 2 2 2 . .
            . . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . .
        `
    }
    projectile = sprites.createProjectileFromSprite(laserImg, cyberPacman, dx, dy)
    projectile.data.pierceLeft = laserPierceCount
    timesincelaser = game.runtime()
}
function drawDungeonMap(canvas: Image, offsetX: number, offsetY: number, cellSize: number, gap: number) {
    for (let a = 0; a <= GRID_SIZE - 1; a++) {
        for (let h = 0; h <= GRID_SIZE - 1; h++) {
            bits = dungeonGrid[a][h]
            if (bits > 0 && roomVisited[roomIndex(a, h)] == true) {
                x = offsetX + h * (cellSize + gap)
                y = offsetY + a * (cellSize + gap)
                canvas.fillRect(x, y, cellSize, cellSize, (a == currentRoomRow && h == currentRoomCol) ? 4 : (isBossCell(a, h) ? 8 : 1))
                if ((bits & 1) == 0) {
                    canvas.drawLine(x, y, x + cellSize - 1, y, 15)
                }
                if ((bits & 2) == 0) {
                    canvas.drawLine(x + cellSize - 1, y, x + cellSize - 1, y + cellSize - 1, 15)
                }
                if ((bits & 4) == 0) {
                    canvas.drawLine(x, y + cellSize - 1, x + cellSize - 1, y + cellSize - 1, 15)
                }
                if ((bits & 8) == 0) {
                    canvas.drawLine(x, y, x, y + cellSize - 1, 15)
                }
            }
        }
    }
}
function endMinigame(won: boolean) {
    gameplayState = bossActive ? "boss" : "playing"
    clearMinigameSprites()
    clearMinigameHud()
    acceptingFirewallInput = false
    minigameActive = ""
    setVisible([pauseButton, statusbar, leveltext, bossHpText, cyberPacman], true)
    minimapSprite.setFlag(SpriteFlag.Invisible, !showMinimap)
    resumeBoss()
    applyPlayerSpeed()
    loadRoom(currentRoomRow, currentRoomCol, true)
    // make sure the console reappears after a failed Firewall attempt
    if (currentRoomRow == 2 && currentRoomCol == 1 && !consoleRemoved && console1) {
        console1hidden = false
        saveSettings()
        console1.setFlag(SpriteFlag.Invisible, false)
        console1.setPosition(100, 30)
    }
    cyberPacman.setPosition(minigameReturnX, minigameReturnY)
}
function getFirewallNodeAt(x: number, y: number) {
    for (let u = 0; u <= 2; u++) {
        for (let f = 0; f <= 2; f++) {
            if (Math.abs(x - nodelist[u][f].x) <= 12 && Math.abs(y - nodelist[u][f].y) <= 12) {
                return u * 3 + f
            }
        }
    }
    return -1
}
function visualizeMap() {
    menuTitle = destroyIfExists(menuTitle)
    menuHint = destroyIfExists(menuHint)
    menuHint2 = destroyIfExists(menuHint2)
    cleanUIElements(menuSprites)
    cv = image.create(SCREEN_WIDTH, SCREEN_HEIGHT)
    cv.fill(11)
    drawDungeonMap(cv, 30, 10, 8, 2)
    scene.setBackgroundImage(cv)
    mapExitPrompt = fancyText.create("Press (Comma) to Close Map")
    fancyText.setColor(mapExitPrompt, 15)
    fancyText.setFont(mapExitPrompt, fancyText.bold_sans_7)
    mapExitPrompt.setScale(0.5)
    mapExitPrompt.setPosition(80, 112)
}
function createMinimapImage() {
    size = GRID_SIZE * 4 + 4
    mm = image.create(size, size)
    mm.fill(11)
    mm.drawRect(0, 0, size, size, 15)
    drawDungeonMap(mm, 2, 2, 4, 0)
    return mm
}
browserEvents.A.onEvent(browserEvents.KeyEvent.Pressed, function () {
    if (isGameplayPaused()) {
        return
    }
    if (!console1hidden && console1 && isClose(cyberPacman, console1, 20)) {
        startMinigame("firewall")
        return
    }
    fireLaser()
})
browserEvents.K.onEvent(browserEvents.KeyEvent.Pressed, function () {

    if (gameplayState == "debug" || gameplayState == "howto" || gameplayState == "secret" || minigameActive != "" || gameplayState == "main") {
        return
    }
    sprites.destroyAllSpritesOfKind(SpriteKind.Projectile)
    if (gameplayState == "skill") {
        restoreGameplayState("skilltree")
    } else {
        openSkillTree()
    }
})
function spawnRoomEnemies(row: number, col: number) {
    if (row == 2 && col == 1) {
        return
    }
    if (isBossCell(row, col)) {
        return
    }
    if (row == 0 && col == 0) {
        spawnEnemy(125, 30, 40, row, col)
        return
    }
    let distance = Math.abs(row - 2) + Math.abs(col - 1)
    let maxEnemies = Math.min(2 + Math.floor(distance), 10)
    let count = randint(3, maxEnemies)

    for (let i = 0; i < count; i++) {
        let x = randint(40, 140)
        let y = randint(20, 100)
        if (Math.abs(x - cyberPacman.x) < 35 && Math.abs(y - cyberPacman.y) < 35) {
            x = 135
            y = (i % 2 == 0) ? 25 : 95
        }

        let roll = randint(1, 10)
        let speed = 40
        if (roll <= 2) {
            speed = 65 // Fast rusher
        } else if (roll <= 4) {
            speed = 25 // Slow tank
        } else {
            speed = randint(35, 50) // Standard enemy
        }
        spawnEnemy(x, y, speed, row, col)
    }
}
function roomIndex(row: number, col: number) {
    return row * GRID_SIZE + col
}
function initRoomSpawned() {
    if (roomSpawned.length == 0) {
        for (let i = 0; i < GRID_SIZE * GRID_SIZE; i++) {
            roomSpawned.push(false)
        }
    }
    if (roomVisited.length == 0) {
        for (let i = 0; i < GRID_SIZE * GRID_SIZE; i++) {
            roomVisited.push(false)
        }
    }
}
function enemyInRoom(enemy: Sprite, row: number, col: number) {
    return enemy.data.roomRow == row && enemy.data.roomCol == col
}
function rebuildEnemyPaths() {
    nextRoomIndex = []
    let dist: number[] = []
    for (let i = 0; i < GRID_SIZE * GRID_SIZE; i++) {
        nextRoomIndex.push(-1)
        dist.push(-1)
    }
    if (currentRoomRow < 0 || currentRoomRow >= GRID_SIZE || currentRoomCol < 0 || currentRoomCol >= GRID_SIZE) {
        return
    }
    let startIdx = roomIndex(currentRoomRow, currentRoomCol)
    dist[startIdx] = 0
    nextRoomIndex[startIdx] = startIdx
    // The console room and the boss arena stay safe, so enemies wait outside them.
    if ((currentRoomRow == 2 && currentRoomCol == 1) || isBossCell(currentRoomRow, currentRoomCol)) {
        return
    }
    let queue: number[] = [startIdx]
    let head = 0
    while (head < queue.length) {
        let idx = queue[head]
        head += 1
        let r = Math.floor(idx / GRID_SIZE)
        let c = idx % GRID_SIZE
        let bits = dungeonGrid[r][c]
        let neighbors: number[][] = []
        if ((bits & 1) != 0 && r > 0 && (dungeonGrid[r - 1][c] & 4) != 0) {
            neighbors.push([r - 1, c])
        }
        if ((bits & 2) != 0 && c < GRID_SIZE - 1 && (dungeonGrid[r][c + 1] & 8) != 0) {
            neighbors.push([r, c + 1])
        }
        if ((bits & 4) != 0 && r < GRID_SIZE - 1 && (dungeonGrid[r + 1][c] & 1) != 0) {
            neighbors.push([r + 1, c])
        }
        if ((bits & 8) != 0 && c > 0 && (dungeonGrid[r][c - 1] & 2) != 0) {
            neighbors.push([r, c - 1])
        }
        for (let n of neighbors) {
            let nr = n[0]
            let nc = n[1]
            if (nr == 2 && nc == 1) { continue }
            if (isBossCell(nr, nc)) { continue }
            let nIdx = roomIndex(nr, nc)
            if (dist[nIdx] < 0) {
                dist[nIdx] = dist[idx] + 1
                nextRoomIndex[nIdx] = idx
                queue.push(nIdx)
            }
        }
    }
}
function moveEnemyTowardPlayerRoom(enemy: Sprite) {
    let r = enemy.data.roomRow
    let c = enemy.data.roomCol
    let idx = roomIndex(r, c)
    let next = nextRoomIndex[idx]
    if (next == null || next < 0 || next == idx) {
        enemy.unfollow()
        return
    }
    let nr = Math.floor(next / GRID_SIZE)
    let nc = next % GRID_SIZE
    let doorX = 80
    let doorY = 60
    if (nr < r) {
        doorY = 6
    } else if (nr > r) {
        doorY = 114
    } else if (nc < c) {
        doorX = 6
    } else {
        doorX = 154
    }
    let dx = doorX - enemy.x
    let dy = doorY - enemy.y
    let dist = Math.sqrt(dx * dx + dy * dy)
    let speed = enemy.data.speed || 40
    if (dist < 8) {
        // Cross into the next room and appear just inside the door on the far side.
        enemy.data.roomRow = nr
        enemy.data.roomCol = nc
        if (nr < r) {
            enemy.setPosition(80, 114)
        } else if (nr > r) {
            enemy.setPosition(80, 6)
        } else if (nc < c) {
            enemy.setPosition(154, 60)
        } else {
            enemy.setPosition(6, 60)
        }
        enemy.setVelocity(0, 0)
    } else {
        enemy.setVelocity(dx / dist * speed, dy / dist * speed)
    }
}
function updateEnemies() {
    if (isGameplayPaused()) {
        return
    }
    for (let enemy of sprites.allOfKind(SpriteKind.Follower)) {
        if (!enemy || enemy.data.roomRow == null) {
            continue
        }
        // Boss minions chase the player across every room of the boss arena.
        if (enemy.data.isBossMinion && bossActive && isBossCell(enemy.data.roomRow, enemy.data.roomCol)) {
            enemy.setFlag(SpriteFlag.Invisible, false)
            if (!isClose(enemy, cyberPacman, 10)) {
                enemy.follow(cyberPacman, enemy.data.speed || 50)
            }
            continue
        }
        if (enemyInRoom(enemy, currentRoomRow, currentRoomCol)) {
            enemy.setFlag(SpriteFlag.Invisible, false)
            if (!isClose(enemy, cyberPacman, 10)) {
                enemy.follow(cyberPacman, enemy.data.speed || 40)
            }
        } else {
            enemy.setFlag(SpriteFlag.Invisible, true)
            enemy.unfollow()
            moveEnemyTowardPlayerRoom(enemy)
        }
    }
}


function isClose(mySprite: Sprite, mySprite2: Sprite, dist: number) {
    let dx = mySprite.x - mySprite2.x
    let dy = mySprite.y - mySprite2.y
    return dx * dx + dy * dy < dist * dist
}
controller.down.onEvent(ControllerButtonEvent.Pressed, function () {
    handleNavigation(1)
})
sprites.onOverlap(SpriteKind.Player, SpriteKind.Follower, function (player2, enemy) {
    if (gameplayState == "howto") {
        // touched by an enemy in tutorial -> restart tutorial
        showHowToPlay()
        return
    }
    if (isGameplayPaused()) {
        return
    }
    if (!enemyInRoom(enemy, currentRoomRow, currentRoomCol)) {
        return
    }
    if (game.runtime() < enemyGraceUntil) {
        return
    }
    hitPlayer(enemy)
})
sprites.onOverlap(SpriteKind.Player, SpriteKind.Boss, function (player2, bossSprite) {
    if (isGameplayPaused()) {
        return
    }
    hitPlayer(null)
})
sprites.onOverlap(SpriteKind.Player, SpriteKind.BossShot, function (player2, shot) {
    if (isGameplayPaused()) {
        return
    }
    hitPlayer(shot)
})
function makeFirewallSequence(length: number) {
    let sequence: number[] = []
    for (let index = 0; index < length; index++) {
        sequence.push(Math.floor(Math.random() * 9))
    }
    return sequence
}

browserEvents.MouseLeft.onEvent(browserEvents.MouseButtonEvent.Pressed, function (x, y) {
    if (gameplayState == "pause") {
        return
    }
    if (gameplayState == "howto") {
        openMainMenu()
        return
    }
    if (gameplayState == "main") {
        for (let k = 0; k < activeMenuItems.length; k++) {
            if (Math.abs(y - (menuOptionY + k * menuOptionGap)) <= 5) {
                menuSelection = k
                renderMenuOptions()
                menuConfirm()
                return
            }
        }
        return
    }
    if (gameplayState == "skill") {

        for (let i = 0; i < skills.length; i++) {
            let skill = skills[i]
            if (x >= skill.x && x < skill.x + 9 && y >= skill.y && y < skill.y + 9) {
                let requirementMet = skill.req == -1 || skills[skill.req].unlocked

                if (!skill.unlocked && requirementMet && skillpoints >= skill.cost) {
                    game.splash("Bought " + skill.name)
                    skillpoints -= skill.cost
                    skill.unlocked = true
                    applySkillEffect(i)
                    saveXP()
                    renderSkillTree(bg)
                }
                break
            }
        }
        settings.writeNumberArray("skillUnlocks", skills.map(s => s.unlocked ? 1 : 0))
        return
    }
    if (minigameActive == "firewall" && acceptingFirewallInput) {
        nodeIndex = getFirewallNodeAt(x, y)
        if (nodeIndex >= 0) {
            handleFirewallInput(nodeIndex)
        }
        return
    }
    if (minigameActive == "" && x < 160 && x > 145 && y < 20 && y > 0) {
        if (gameplayState == "debug" || gameplayState == "secret") {
            closeMenu()
        } else {
            openMenu("debug", "Debug Menu", debugMenuItems, 1, 15, 15, 2)
        }
    }
})
let hoveredSkillIndex = -1
browserEvents.onMouseMove(function (x: number, y: number) {
    if (gameplayState !== "skill" || minigameActive !== "") {
        return;
    }
    let foundIndex = -1
    for (let i = 0; i < skills.length; i++) {
        let skill = skills[i]
        if (x >= skill.x && x < skill.x + 9 && y >= skill.y && y < skill.y + 9) {
            foundIndex = i
            break
        }
    }
    if (foundIndex != hoveredSkillIndex) {
        hoveredSkillIndex = foundIndex
        renderSkillTree(bg)
    }

})
function restoreGameplayState(kind: string) {
    gameplayState = bossActive ? "boss" : "playing"
    mapExitPrompt = destroyIfExists(mapExitPrompt)
    cleanUIElements(menuSprites)
    setVisible([pauseButton, cyberPacman, statusbar, leveltext, bossHpText], true)
    minimapSprite.setFlag(SpriteFlag.Invisible, !showMinimap)
    pauseButton.setImage(pauseIcon)
    if (kind == "debug") {
        cyberPacman.setPosition(debugPlayerX, debugPlayerY)
    } else if (kind == "skilltree") {
        cyberPacman.setPosition(skillTreePlayerX, skillTreePlayerY)
    }
    resumeBoss()
    applyPlayerSpeed()
    loadRoom(currentRoomRow, currentRoomCol, false)
}

function isBossCell(row: number, col: number) {
    return row >= BOSS_ROW && row < BOSS_ROW + BOSS_SIZE && col >= BOSS_COL && col < BOSS_COL + BOSS_SIZE
}
function roomIsBossLocked(row: number, col: number) {
    return isBossCell(row, col) && !(hasRedKey == true)
}
function currentFirewallSequence() {
    if (firewallRound == 2) {
        return round2sequence
    }
    if (firewallRound == 3) {
        return round3sequence
    }
    return round1sequence
}

function spawnEnemy(x: number, y: number, speed: number, row: number, col: number) {
    enemy4 = sprites.create(makeMiniDroneImage(), SpriteKind.Follower)
    enemy4.setScale(0.17, ScaleAnchor.Middle)
    enemy4.setPosition(x, y)
    enemy4.data.speed = speed
    enemy4.data.roomRow = row
    enemy4.data.roomCol = col
    enemy4.follow(cyberPacman, speed)
    return enemy4
}
function drawBossBackground(row: number, col: number) {
    if (!(bossBackground)) {
        bossBackground = image.create(SCREEN_WIDTH, SCREEN_HEIGHT)
    }
    bossBackground.fill(1)
    r = row - BOSS_ROW
    c = col - BOSS_COL
    if (r == 0) {
        bossBackground.fillRect(0, 0, SCREEN_WIDTH, 3, 2)
    }
    if (r == BOSS_SIZE - 1) {
        bossBackground.fillRect(0, SCREEN_HEIGHT - 3, SCREEN_WIDTH, 3, 2)
    }
    if (c == 0) {
        if (r == BOSS_ENTRANCE_ROW - BOSS_ROW) {
            bossBackground.fillRect(0, 0, 3, 52, 2)
            bossBackground.fillRect(0, 68, 3, SCREEN_HEIGHT - 68, 2)
            drawDoor(bossBackground, 3, 2)
        } else {
            bossBackground.fillRect(0, 0, 3, SCREEN_HEIGHT, 2)
        }
    }
    if (c == BOSS_SIZE - 1) {
        bossBackground.fillRect(SCREEN_WIDTH - 3, 0, 3, SCREEN_HEIGHT, 2)
    }
}
function resetFirewallNodes() {
    for (let s = 0; s <= 2; s++) {
        for (let d = 0; d <= 2; d++) {
            nodelist[s][d].setImage(blanknode.image)
        }
    }
}

sprites.onOverlap(SpriteKind.Boss, SpriteKind.Projectile, function (bossSprite, laser) {
    if (isGameplayPaused()) {
        return
    }
    if (!bossActive || bossDefeated) {
        return
    }
    damageBoss(1)
    sprites.destroy(laser)
})
sprites.onOverlap(SpriteKind.Follower, SpriteKind.Projectile, function (enemy7, laser) {
    if (gameplayState == "howto") {
        // shoot tutorial enemies: destroy both
        laser.destroy()
        enemy7.destroy()
        // remove from tutorial tracking
        for (let i = 0; i < tutorialEnemies.length; i++) {
            if (tutorialEnemies[i] == enemy7) {
                tutorialEnemies.splice(i, 1)
                break
            }
        }
        return
    }
    if (isGameplayPaused()) {
        return
    }
    if (!enemyInRoom(enemy7, currentRoomRow, currentRoomCol)) {
        return
    }
    let xpGain = 10 * xpMultiplier
    statusbar.value += xpGain
    xp += xpGain
    xptonext -= xpGain
    while (xptonext <= 0) {
        let overflow = -xptonext
        statusbar.value = 0
        xplevel += 1
        xptonext = 30 * xplevel
        statusbar.max = 30 * xplevel
        fancyText.setText(leveltext, `Level ${xplevel}`)
        skillpoints++
        statusbar.value = overflow
        xptonext -= overflow
    }
    saveXP()

    let pierceLeft = laser.data.pierceLeft
    sprites.destroy(enemy7)
    saveEnemies()
    if (pierceLeft > 0) {
        laser.data.pierceLeft = pierceLeft - 1
    } else {
        sprites.destroy(laser)
    }
})
let skillpoints = 0
function handleFirewallInput(nodeIndex: number) {
    if (!(acceptingFirewallInput) || minigameActive != "firewall") {
        return
    }
    sequence3 = currentFirewallSequence()
    v = Math.floor(nodeIndex / 3)
    g = nodeIndex % 3
    const clickedNode = nodelist[v][g]
    if (nodeIndex == sequence3[firewallInputIndex]) {
        clickedNode.setImage(correctnode.image)
        firewallInputIndex += 1
        if (firewallInputIndex >= sequence3.length) {
            acceptingFirewallInput = false
            if (firewallRound >= 3) {
                makeHudText("FIREWALL BREACHED", 80, 10, 7, SpriteKind.minigameHud)
                control.runInBackground(function () {
                    pause(900)
                    if (minigameActive == "firewall") {
                        // spawn the red key for the player to collect instead of just granting it
                        consoleRemoved = true
                        console1hidden = true
                        saveSettings()
                        if (console1) {
                            sprites.destroy(console1)
                            console1 = null
                        }
                        redKey = sprites.create(makeKeyImage(), SpriteKind.Hud)
                        redKey.setPosition(80, 60)
                        endMinigame(true)
                    }
                })
            } else {
                clearText2 = makeHudText(`ROUND ${firewallRound} CLEAR`, 80, 10, 7, SpriteKind.minigameHud)
                control.runInBackground(function () {
                    pause(900)
                    if (minigameActive == "firewall") {
                        sprites.destroy(clearText2)
                        firewallRound += 1
                        playFirewallSequence(false)
                    }
                })
            }
        } else {
            control.runInBackground(function () {
                pause(250)
                if (minigameActive == "firewall") {
                    clickedNode.setImage(blanknode.image)
                }
            })
        }
    } else {
        acceptingFirewallInput = false
        clickedNode.setImage(wrongnode.image)
        makeHudText("SEQUENCE FAILED", 80, 10, 2, SpriteKind.minigameHud)
        control.runInBackground(function () {
            pause(900)
            if (minigameActive == "firewall") {
                endMinigame(false)
            }
        })
    }
}
let secretBuffer = ""
browserEvents.S.onEvent(browserEvents.KeyEvent.Pressed, function () { checkSecretCode("s") })
browserEvents.E.onEvent(browserEvents.KeyEvent.Pressed, function () { checkSecretCode("e") })
browserEvents.C.onEvent(browserEvents.KeyEvent.Pressed, function () { checkSecretCode("c") })
browserEvents.R.onEvent(browserEvents.KeyEvent.Pressed, function () { checkSecretCode("r") })
browserEvents.T.onEvent(browserEvents.KeyEvent.Pressed, function () { checkSecretCode("t") })




let bossEdgeDown = false
let bossEdgeUp = false
let bossEdgeRight = false
let bossEdgeLeft = false
let inDoorX = false
let inDoorY = false
let g = 0
let v = 0
let sequence3: number[] = []
let c = 0
let r = 0
let debugPlayerY = 0
let debugPlayerX = 0
let nodeIndex = 0
let gameOverTriggered = false
let mm: Image = null
let size = 0
let cv: Image = null
let y = 0
let x = 0
let projectile: Sprite = null
let round3sequence: number[] = []
let round2sequence: number[] = []
let round1sequence: number[] = []
let newNode: Sprite = null
let wrongnode: Sprite = null
let correctnode: Sprite = null
let item: Sprite = null
let firewallInputIndex = 0
let opt: fancyText.TextSprite = null
let pauseButton: Sprite = null
let popup1hidden = false
let SCREEN_HEIGHT = 0
let SCREEN_WIDTH = 0
let GRID_SIZE = 0
let popup1: fancyText.TextSprite = null
let cyberPacman: Sprite = null
let facingright = false
cyberPacman = sprites.create(img`
        .................66666666fffffffffffff66666666...............
        .................66666666fffffffffffff66666666...............
        .............666666fffffffffffffffffffffffff666666...........
        .............666666fffffffffffffffffffffffff666666...........
        ...........6666fffffffffffffffffffffffffffffffff6666.........
        ...........6666fffffffffffffffffffffffffffffffff6666.........
        .........6666ffffff22222222fffffffffffffffffffffff6666.......
        .........6666ffffff22222222fffffffffffffffffffffff6666.......
        .......6666ffffffff22222222fffffffffffffffffffffffff6666.....
        .......6666ffffffff22222222fffffffffffffffffffffffff6666.....
        .....6666ffffffffff22222222fffffffffffffffffffffffffff6666...
        .....6666ffffffffff22222222fffffffffffffffffffffffffff6666...
        .....66fffffffffffffffffffffffffffffffffffffffffffffffff66...
        .....66fffffffffffffffffffffffffffffffffffffffffffffffff66...
        ...6666fffffffffffffffffffffffffffffffffffffffffff...........
        ...6666fffffffffffffffffffffffffffffffffffffffffff...........
        ...66fffffffffffffffffffffffffffffffffffffffff...............
        ...66fffffffffffffffffffffffffffffffffffffffff...............
        .6666fffffffffffffffffffffffffffffffffffff...................
        .6666fffffffffffffffffffffffffffffffffffff...................
        .66fffffffffffffffffffffffffffffffffff.......................
        .66fffffffffffffffffffffffffffffffffff.......................
        .66fffffffffffffffffffffffffffffff...........................
        .66fffffffffffffffffffffffffffffff...........................
        .66ffffffffffffffffffffffffff................................
        .66ffffffffffffffffffffffffff................................
        .66ffffffffffffffffffffff....................................
        .66ffffffffffffffffffffff....................................
        .66ffffffffffffffffff........................................
        .66ffffffffffffffffff........................................
        .66ffffffffffffffffff........................................
        .66ffffffffffffffffffffff....................................
        .66ffffffffffffffffffffff....................................
        .66ffffffffffffffffffffffffff................................
        .66ffffffffffffffffffffffffff................................
        .66fffffffffffffffffffffffffffffff...........................
        .66fffffffffffffffffffffffffffffff...........................
        .66fffffffffffffffffffffffffffffffffff.......................
        .66fffffffffffffffffffffffffffffffffff.......................
        .6666fffffffffffffffffffffffffffffffffffff...................
        .6666fffffffffffffffffffffffffffffffffffff...................
        ...66fffffffffffffffffffffffffffffffffffffffff...............
        ...66fffffffffffffffffffffffffffffffffffffffff...............
        ...6666fffffffffffffffffffffffffffffffffffffffffff...........
        ...6666fffffffffffffffffffffffffffffffffffffffffff...........
        .....66fffffffffffffffffffffffffffffffffffffffffffffffff66...
        .....66fffffffffffffffffffffffffffffffffffffffffffffffff66...
        .....6666fffffffffffffffffffffffffffffffffffffffffffffff6666.
        .....6666fffffffffffffffffffffffffffffffffffffffffffffff6666.
        .......6666fffffffffffffffffffffffffffffffffffffffffff6666...
        .......6666fffffffffffffffffffffffffffffffffffffffffff6666...
        .........6666fffffffffffffffffffffffffffffffffffffff6666.....
        .........6666fffffffffffffffffffffffffffffffffffffff6666.....
        ...........6666fffffffffffffffffffffffffffffffff6666.........
        ...........6666fffffffffffffffffffffffffffffffff6666.........
        .............666666fffffffffffffffffffffffff666666...........
        .............666666fffffffffffffffffffffffff666666...........
        .................66666666fffffffffffff66666666...............
        .................66666666fffffffffffff66666666...............
        .......................66666666666666666.....................
        .............................................................
        `, SpriteKind.Player)
let roomSpawned: boolean[] = []
let roomVisited: boolean[] = []
let nextRoomIndex: number[] = []
let clearText2: fancyText.TextSprite = null
let node: Sprite = null
let enemy4: Sprite = null
let speed = 0
let sequence2: number[] = []
let firewallRound = 0
let blanknode: Sprite = null
let sequencenode: Sprite = null
let nodelist: Sprite[][] = []
let acceptingFirewallInput = false
let hasRedKey = false
let redKey: Sprite = null
let showCoordinates = false
let currentRoomRow = 0
let currentRoomCol = 0
let roomBitValue = 0
let coordsText: fancyText.TextSprite = null
let mapExitPrompt: fancyText.TextSprite = null
let labels: string[] = []
let bits = 0
let console1: Sprite = null
let consoleRemoved = false
let console1hidden = false
let roomTemplates: Image[] = []
let minimapSprite: Sprite = null
let bossBackground: Image = null
let bg: Image = null

let enemyGraceUntil = 0
let minigameActive = ""
let baseImg: Image = null
facingright = true
let xp = 0
let xplevel = 1
let xptonext = 30
let leveltext = fancyText.create(`Level ${xplevel}`)
fancyText.setFont(leveltext, fancyText.bold_sans_7)
fancyText.setColor(leveltext, 15)
leveltext.setScale(0.5)
leveltext.setPosition(120, 102)
function loadRoom(row: number, col: number, grantGrace: boolean) {
    settings.writeNumberArray("room", [row, col])
    if (grantGrace) {
        enemyGraceUntil = game.runtime() + 1000
    }
    initRoomSpawned()
    roomVisited[roomIndex(row, col)] = true
    sprites.destroyAllSpritesOfKind(SpriteKind.Projectile)
    console1hidden = true
    saveSettings()
    if (console1) {
        console1.setFlag(SpriteFlag.Invisible, true)
    }
    coordsText = destroyIfExists(coordsText)

    roomBitValue = dungeonGrid[row][col]
    if (showCoordinates) {
        coordsText = fancyText.create(`(${row}, ${col})`)
        fancyText.setColor(coordsText, 15)
        fancyText.setFont(coordsText, fancyText.bold_sans_7)
        coordsText.setScale(0.5)
        coordsText.setPosition(10, 112)
    }
    if (minimapSprite) {
        minimapSprite.setImage(createMinimapImage())
    }
    if (row == 2 && col == 1 && !consoleRemoved && console1) {
        console1hidden = false
        saveSettings()
        console1.setFlag(SpriteFlag.Invisible, false)
        console1.setPosition(100, 30)
    }
    if (isBossCell(row, col)) {
        drawBossBackground(row, col)
        scene.setBackgroundImage(bossBackground)
        startBossFight()
    }
    else {
        gameplayState = "playing"
        scene.setBackgroundImage(roomTemplates[roomBitValue])
        sprites.destroyAllSpritesOfKind(SpriteKind.BossShot)
    }
    let idx = roomIndex(row, col)
    if (!roomSpawned[idx]) {
        roomSpawned[idx] = true
        spawnRoomEnemies(row, col)
        saveEnemies()
    }
    rebuildEnemyPaths()
    updateEnemies()
    // keep boss minions with the player as they move through boss-arena rooms
    if (bossPhase == 2 && isBossCell(row, col)) {
        for (let enemy of sprites.allOfKind(SpriteKind.Follower)) {
            if (enemy && enemy.data.isBossMinion) {
                enemy.data.roomRow = row
                enemy.data.roomCol = col
                enemy.setFlag(SpriteFlag.Invisible, false)
                enemy.unfollow()
                enemy.setPosition(cyberPacman.x + 24, cyberPacman.y + 24)
            }
        }
    }
    applyPlayerSpeed()
}
function drawDoor(bg: Image, side: number, color: number = 15) {
    for (let n = 0; n <= 20; n++) {
        if (side == 0) {
            bg.drawLine(Math.map(n, 0, 20, 72, 60), n, Math.map(n, 0, 20, 88, 100), n, color)
        }
        if (side == 1) {
            bg.drawLine(159 - n, Math.map(n, 0, 20, 52, 40), 159 - n, Math.map(n, 0, 20, 68, 80), color)
        }
        if (side == 2) {
            bg.drawLine(Math.map(n, 0, 20, 72, 60), 119 - n, Math.map(n, 0, 20, 88, 100), 119 - n, color)
        }
        if (side == 3) {
            bg.drawLine(n, Math.map(n, 0, 20, 52, 40), n, Math.map(n, 0, 20, 68, 80), color)
        }
    }
    return bg
}

firewallRound = 1
let minigameReturnX: number
let minigameReturnY: number
popup1 = fancyText.create("(A)")
popup1.setKind(SpriteKind.popuptext)
popup1.setScale(0.5)
popup1.setPosition(120, 20)
fancyText.setColor(popup1, 15)
popup1.setFlag(SpriteFlag.Invisible, true)
showCoordinates = true
GRID_SIZE = 10
SCREEN_WIDTH = 160
SCREEN_HEIGHT = 120


/**/
popup1hidden = true
console1 = sprites.create(image.create(16, 16), SpriteKind.Hud)
console1.image.fill(7)
console1.setFlag(SpriteFlag.Invisible, true)
console1hidden = true
let lastSavedX: number
let lastSavedY: number

function saveSettings() {
    settings.writeNumberArray("settings", [
        showCoordinates ? 1 : 0,
        showMinimap ? 1 : 0,
        popup1hidden ? 1 : 0,
        console1hidden ? 1 : 0,
        hasRedKey ? 1 : 0,
        consoleRemoved ? 1 : 0
    ])
}

function saveXP() {
    settings.writeNumberArray("xp stuff", [
        xp,
        xplevel,
        xptonext,
        skillpoints,
        xpMultiplier,
        ghostStepCharges
    ])
}

function saveEnemies() {
    initRoomSpawned()
    settings.writeNumberArray("roomSpawned", roomSpawned.map(v => v ? 1 : 0))
    settings.writeNumberArray("roomVisited", roomVisited.map(v => v ? 1 : 0))
    let enemyData: number[] = []
    for (let enemy of sprites.allOfKind(SpriteKind.Follower)) {
        if (enemy && enemy.data.roomRow != null && !enemy.data.isBossMinion) {
            enemyData.push(Math.round(enemy.x))
            enemyData.push(Math.round(enemy.y))
            enemyData.push(enemy.data.speed || 40)
            enemyData.push(enemy.data.roomRow)
            enemyData.push(enemy.data.roomCol)
        }
    }
    settings.writeNumberArray("enemies", enemyData)
}

function loadProgress() {
    initRoomSpawned()
    if (settings.exists("roomSpawned")) {
        let savedSpawned = settings.readNumberArray("roomSpawned")
        for (let i = 0; i < roomSpawned.length && i < savedSpawned.length; i++) {
            roomSpawned[i] = savedSpawned[i] == 1
        }
    }
    if (settings.exists("roomVisited")) {
        let savedVisited = settings.readNumberArray("roomVisited")
        for (let i = 0; i < roomVisited.length && i < savedVisited.length; i++) {
            roomVisited[i] = savedVisited[i] == 1
        }
    }

    if (settings.exists("room")) {
        let savedRoom = settings.readNumberArray("room")
        if (savedRoom && savedRoom.length >= 2) {
            currentRoomRow = savedRoom[0]
            currentRoomCol = savedRoom[1]
        }
    } else {
        currentRoomRow = 0
        currentRoomCol = 0
    }

    if (settings.exists("xp stuff")) {
        const savedXP = settings.readNumberArray("xp stuff")
        xp = savedXP[0] || 0
        xplevel = savedXP[1] || 1
        xptonext = savedXP[2] || 30
        statusbar.max = 30 * xplevel
        statusbar.value = statusbar.max - xptonext
        fancyText.setText(leveltext, `Level ${xplevel}`)
        skillpoints = savedXP.length > 3 ? savedXP[3] : 0
        xpMultiplier = 1
        ghostStepCharges = savedXP.length > 5 ? savedXP[5] : 0
    } else {
        xp = 0
        xplevel = 1
        xptonext = 30
        skillpoints = 0
        xpMultiplier = 1
        ghostStepCharges = 0
    }

    if (settings.exists("skillUnlocks")) {
        let savedSkills = settings.readNumberArray("skillUnlocks")
        if (savedSkills) {
            for (let i = 0; i < skills.length && i < savedSkills.length; i++) {
                skills[i].unlocked = (savedSkills[i] == 1)
                if (skills[i].unlocked && i != 3 && i != 8) {
                    applySkillEffect(i)
                }
            }
        }
    }

    if (settings.exists("pacmanpos")) {
        let pos = settings.readNumberArray("pacmanpos")
        if (pos && pos.length >= 2) {
            cyberPacman.setPosition(pos[0], pos[1])
        } else {
            cyberPacman.setPosition(80, 60)
        }
    } else {
        cyberPacman.setPosition(80, 60)
    }

    if (settings.exists("settings")) {
        const savedSettings = settings.readNumberArray("settings")
        showCoordinates = savedSettings[0] == 1
        showMinimap = savedSettings[1] == 1
        popup1hidden = savedSettings[2] == 1
        console1hidden = savedSettings[3] == 1
        hasRedKey = savedSettings.length > 4 ? savedSettings[4] == 1 : false
        consoleRemoved = savedSettings.length > 5 ? savedSettings[5] == 1 : false
    } else {
        showCoordinates = true
        showMinimap = true
        popup1hidden = false
        console1hidden = false
        hasRedKey = false
        consoleRemoved = false
    }

    if (settings.exists("enemies")) {
        let enemyData = settings.readNumberArray("enemies")
        for (let i = 0; i + 4 < enemyData.length; i += 5) {
            let r = enemyData[i + 3]
            let c = enemyData[i + 4]
            roomSpawned[roomIndex(r, c)] = true
            let e = spawnEnemy(
                enemyData[i],
                enemyData[i + 1],
                enemyData[i + 2],
                r,
                c
            )
            if (!enemyInRoom(e, currentRoomRow, currentRoomCol)) {
                e.setFlag(SpriteFlag.Invisible, true)
                e.unfollow()
            }
        }
    }
}

function resetProgress() {
    currentRoomRow = 0
    currentRoomCol = 0
    xp = 0
    xplevel = 1
    xptonext = 30
    skillpoints = 0
    xpMultiplier = 1
    ghostStepCharges = 0
    SPEED = 100
    laser_cooldown = 200
    laserPierceCount = 0
    firewallSequenceDelay = 180
    arenaBoostLevel = 0
    hasRedKey = false
    consoleRemoved = false
    console1hidden = true
    popup1hidden = true
    roomSpawned = []
    roomVisited = []
    for (let skill of skills) {
        skill.unlocked = false
    }
    settings.writeNumberArray("room", [0, 0])
    settings.writeNumberArray("pacmanpos", [80, 60])
    settings.writeNumberArray("skillUnlocks", [])
    settings.writeNumberArray("xp stuff", [0, 1, 30, 0, 1, 0])
    settings.writeNumberArray("settings", [showCoordinates ? 1 : 0, showMinimap ? 1 : 0, 1, 1, 0, 0])
    settings.writeNumberArray("enemies", [])
    settings.writeNumberArray("roomSpawned", [])
    settings.writeNumberArray("roomVisited", [])
}

//on start
loadProgress()

// for testing,  uncomment to comment everything below
// statusbar.setFlag(SpriteFlag.Invisible, true)
pauseButton = sprites.create(img`
    . . . . . . . . . . . . . . . .
    . . . . . . . . . . . . . . . .
    . . . f f f . . . f f f . . . .
    . . . f f f . . . f f f . . . .
    . . . f f f . . . f f f . . . .
    . . . f f f . . . f f f . . . .
    . . . f f f . . . f f f . . . .
    . . . f f f . . . f f f . . . .
    . . . f f f . . . f f f . . . .
    . . . f f f . . . f f f . . . .
    . . . f f f . . . f f f . . . .
    . . . f f f . . . f f f . . . .
    . . . f f f . . . f f f . . . .
    . . . . . . . . . . . . . . . .
    . . . . . . . . . . . . . . . .
    . . . . . . . . . . . . . . . .
`, SpriteKind.Hud)
pauseButton.setPosition(155, 10)
keymap.setPlayerKeys(1, keymap.KeyCode.UpArrow, keymap.KeyCode.DownArrow, keymap.KeyCode.LeftArrow, keymap.KeyCode.RightArrow, keymap.KeyCode.Space, keymap.KeyCode.None)
roomTemplates = pregenerateRoomTemplates()

cyberPacman.setScale(0.25, ScaleAnchor.Middle)

minimapSprite = sprites.create(createMinimapImage(), SpriteKind.Hud)
minimapSprite.setPosition(25, 95)
minimapSprite.z = -1
bg = image.create(160, 120)
bg.fill(1)
loadRoom(currentRoomRow, currentRoomCol, true)
openMainMenu()
game.onUpdateInterval(500, function () {
    if (cyberPacman && (Math.round(cyberPacman.x) != lastSavedX || Math.round(cyberPacman.y) != lastSavedY)) {
        lastSavedX = Math.round(cyberPacman.x)
        lastSavedY = Math.round(cyberPacman.y)
        settings.writeNumberArray("pacmanpos", [lastSavedX, lastSavedY])
        saveEnemies()
    }
})
game.onUpdate(function () {
    info.setLife(ghostStepCharges+1)
    if (gameplayState == "howto") {
        updateTutorial()
        return
    }
    // collect the red key dropped by the firewall
    if (redKey && !hasRedKey && isClose(cyberPacman, redKey, 10)) {
        hasRedKey = true
        redKey.destroy()
        redKey = null
        saveSettings()
        game.splash("RED KEY GOT")
    }
    if (isGameplayPaused()) {
        return
    }
    if (!console1hidden && console1 && isClose(cyberPacman, console1, 20)) {
        if (popup1hidden) {
            popup1.setFlag(SpriteFlag.Invisible, false)
            popup1hidden = false
            saveSettings()
        }
    } else if (!(popup1hidden)) {
        popup1.setFlag(SpriteFlag.Invisible, true)
        popup1hidden = true
        saveSettings()
    }
    if (facingright && cyberPacman.vx < 0) {
        cyberPacman.image.flipX()
        facingright = false
    } else if (!(facingright) && cyberPacman.vx > 0) {
        cyberPacman.image.flipX()
        facingright = true
    }
    minimapSprite.setFlag(SpriteFlag.Invisible, !showMinimap)
    inDoorY = cyberPacman.y >= 52 && cyberPacman.y <= 68
    inDoorX = cyberPacman.x >= 72 && cyberPacman.x <= 88
    bossEdgeLeft = isBossCell(currentRoomRow, currentRoomCol) && isBossCell(currentRoomRow, currentRoomCol - 1)
    bossEdgeRight = isBossCell(currentRoomRow, currentRoomCol) && isBossCell(currentRoomRow, currentRoomCol + 1)
    bossEdgeUp = isBossCell(currentRoomRow, currentRoomCol) && isBossCell(currentRoomRow - 1, currentRoomCol)
    bossEdgeDown = isBossCell(currentRoomRow, currentRoomCol) && isBossCell(currentRoomRow + 1, currentRoomCol)
     inDoorY = cyberPacman.y >= 52 && cyberPacman.y <= 68
     inDoorX = cyberPacman.x >= 72 && cyberPacman.x <= 88

    if (cyberPacman.x < 0) {
        tryMoveRoom(0, -1, 8, inDoorY, 155, cyberPacman.y)
    } else if (cyberPacman.x > SCREEN_WIDTH) {
        tryMoveRoom(0, 1, 2, inDoorY, 5, cyberPacman.y)
    } else if (cyberPacman.y < 0) {
        tryMoveRoom(-1, 0, 1, inDoorX, cyberPacman.x, 115)
    } else if (cyberPacman.y > SCREEN_HEIGHT) {
        tryMoveRoom(1, 0, 4, inDoorX, cyberPacman.x, 5)
    }
    updateEnemies()
    updateBoss()
})
