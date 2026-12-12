

/**
 * WallCheck 2.0
 * Line-of-sight and fan-shaped raycasting for MakeCode Arcade.
 */

//% weight=100 color=#440055 icon="\uf0c1"
namespace WallCheck {

    // --------------------------------------------------
    // SETTINGS
    // --------------------------------------------------

    // Default width preserves the original 2-pixel offsets.
    let rayWidth = 4

    /**
     * Sets the global width of all rays, in pixels.
     * Width 4 means offsets of -2, 0, and +2 pixels.
     */
    //% block="set ray width to $width pixels"
    //% blockId=wallcheck_set_ray_width
    //% width.min=0 width.max=64 width.defl=4
    export function setRayWidth(width: number): void {
        rayWidth = Math.max(0, width)
    }

    // --------------------------------------------------
    // INTERNAL RAY CASTING
    // --------------------------------------------------

    function castSingleRay(
        startX: number,
        startY: number,
        angle: number,
        maxDistance: number,
        origin: Sprite,
        targetSprites: Sprite[],
        wallHandler: (tileColumn: number, tileRow: number,
            hitX: number, hitY: number, distance: number,
            angle: number, rayIndex: number) => void,
        spriteHandler: (hitSprite: Sprite,
            hitX: number, hitY: number, distance: number,
            angle: number, rayIndex: number) => void,
        rayIndex: number
    ): void {

        const radians = angle * Math.PI / 180
        const dirX = Math.cos(radians)
        const dirY = Math.sin(radians)

        // Perpendicular direction for the two side checks.
        const perpendicularX = -dirY
        const perpendicularY = dirX

        const halfWidth = rayWidth / 2
        const stepSize = 2
        const steps = Math.ceil(maxDistance / stepSize)

        for (let i = 1; i <= steps; i++) {
            const distance = Math.min(i * stepSize, maxDistance)

            const centerX = startX + dirX * distance
            const centerY = startY + dirY * distance

            // Check left, center, and right paths.
            for (let side = -1; side <= 1; side++) {

                const offset = side * halfWidth

                const checkX = centerX + perpendicularX * offset
                const checkY = centerY + perpendicularY * offset

                const tileColumn = Math.floor(checkX / 16)
                const tileRow = Math.floor(checkY / 16)

                // Walls take priority if both are encountered
                // at the same sample position.
                const location = tiles.getTileLocation(
                    tileColumn,
                    tileRow
                )

                if (tiles.tileAtLocationIsWall(location)) {
                    wallHandler(
                        tileColumn,
                        tileRow,
                        checkX,
                        checkY,
                        distance,
                        angle,
                        rayIndex
                    )
                    return
                }

                // Check sprites at this sample position.
                for (const target of targetSprites) {
                    if (target != origin) {
                        const halfSpriteWidth = target.width / 2
                        const halfSpriteHeight = target.height / 2

                        if (
                            checkX >= target.x - halfSpriteWidth &&
                            checkX <= target.x + halfSpriteWidth &&
                            checkY >= target.y - halfSpriteHeight &&
                            checkY <= target.y + halfSpriteHeight
                        ) {
                            spriteHandler(
                                target,
                                checkX,
                                checkY,
                                distance,
                                angle,
                                rayIndex
                            )
                            return
                        }
                    }
                }
            }
        }
    }

    // --------------------------------------------------
    // EXISTING LINE OF SIGHT
    // --------------------------------------------------

    /**
     * Returns true if a wall blocks the line between two sprites.
     * Uses the global ray width.
     */
    //% block="wall between $first and $second"
    //% blockId=wallcheck_between_sprites
    //% first.shadow=variables_get
    //% second.shadow=variables_get
    export function isWallBetween(
        first: Sprite,
        second: Sprite
    ): boolean {

        const dx = second.x - first.x
        const dy = second.y - first.y

        const distance = Math.sqrt(dx * dx + dy * dy)

        if (distance < 1) {
            return false
        }

        const steps = Math.ceil(distance / 4)

        const perpendicularX = -dy / distance
        const perpendicularY = dx / distance
        const halfWidth = rayWidth / 2

        for (let i = 1; i < steps; i++) {
            const t = i / steps

            const centerX = first.x + dx * t
            const centerY = first.y + dy * t

            for (let side = -1; side <= 1; side++) {
                const offset = side * halfWidth

                const checkX = centerX + perpendicularX * offset
                const checkY = centerY + perpendicularY * offset

                const location = tiles.getTileLocation(
                    Math.floor(checkX / 16),
                    Math.floor(checkY / 16)
                )

                if (tiles.tileAtLocationIsWall(location)) {
                    return true
                }
            }
        }

        return false
    }

    // --------------------------------------------------
    // EXISTING VISIBILITY EVENT
    // --------------------------------------------------

    /**
     * Runs code whenever sprites of these kinds have clear sight.
     * @param kind first sprite kind
     * @param otherKind second sprite kind
     * @param handler code to run
     */
    //% block="on $sprite of kind $kind sees $otherSprite of kind $otherKind"
    //% blockId=wallcheck_on_sees
    //% blockAllowMultiple=1
    //% draggableParameters
    export function onSees(
        kind: number,
        otherKind: number,
        handler: (sprite: Sprite, otherSprite: Sprite) => void
    ): void {

        game.onUpdate(function () {
            const firstSprites = sprites.allOfKind(kind)
            const secondSprites = sprites.allOfKind(otherKind)

            for (const sprite of firstSprites) {
                for (const otherSprite of secondSprites) {
                    if (
                        sprite != otherSprite &&
                        !isWallBetween(sprite, otherSprite)
                    ) {
                        handler(sprite, otherSprite)
                    }
                }
            }
        })
    }


    // --------------------------------------------------
    // FAN RAYCASTING 5.0~
    // --------------------------------------------------

    let lastTilesHit: Image[] = []
    let lastSpritesHit: Sprite[] = []

    /**
     * Casts multiple rays and stores their first hits.
     * Misses are not added to either array.
     */

    //% block="cast around x $startX y $startY starting degrees $startingDegrees degrees between rays $degreesBetween amount $rayCount minimum length $minLength maximum length $maxLength target kind $targetKind"
    //% blockId=wallcheck_cast_around
    //% inlineInputMode=inline
    //% startX.defl=0
    //% startY.defl=0
    //% startingDegrees.defl=0
    //% degreesBetween.defl=15
    //% rayCount.min=1 rayCount.max=128 rayCount.defl=24
    //% minLength.min=0 minLength.max=512 minLength.defl=0
    //% maxLength.min=1 maxLength.max=512 maxLength.defl=100
    //% targetKind.shadow=spritekind
    export function castAround(
        startX: number,
        startY: number,
        startingDegrees: number,
        degreesBetween: number,
        rayCount: number,
        minLength: number,
        maxLength: number,
        targetKind: number
    ): void {

        lastTilesHit = []
        lastSpritesHit = []

        rayCount = Math.max(1, Math.floor(rayCount))
        minLength = Math.max(0, minLength)
        maxLength = Math.max(minLength, maxLength)

        const targets = sprites.allOfKind(targetKind)

        for (let ray = 0; ray < rayCount; ray++) {

            const angle = startingDegrees + ray * degreesBetween
            const radians = angle * Math.PI / 180

            const dirX = Math.cos(radians)
            const dirY = Math.sin(radians)

            const perpendicularX = -dirY
            const perpendicularY = dirX

            const halfWidth = rayWidth / 2
            const stepSize = 2
            const steps = Math.ceil(maxLength / stepSize)

            let foundSprite: Sprite = null
            let foundWall = false

            for (let step = 1; step <= steps; step++) {

                const distance = Math.min(step * stepSize, maxLength)

                if (distance < minLength) {
                    continue
                }

                const centerX = startX + dirX * distance
                const centerY = startY + dirY * distance

                for (let side = -1; side <= 1; side++) {

                    const offset = side * halfWidth

                    const checkX = centerX + perpendicularX * offset
                    const checkY = centerY + perpendicularY * offset

                    const column = Math.floor(checkX / 16)
                    const row = Math.floor(checkY / 16)

                    const location = tiles.getTileLocation(column, row)

                    if (tiles.tileAtLocationIsWall(location)) {
                        lastTilesHit.push(
                            tiles.tileImageAtLocation(location)
                        )
                        foundWall = true
                        break
                    }

                    if (foundSprite == null) {
    for (const target of targets) {

        const halfW = target.width / 2
        const halfH = target.height / 2

       
                    if (foundSprite == null) {
                        for (const target of targets) {
                            const halfW = target.width / 2
                            const halfH = target.height / 2

                            if (
                                checkX >= target.x - halfW &&
                                checkX <= target.x + halfW &&
                                checkY >= target.y - halfH &&
                                checkY <= target.y + halfH
                            ) {
                                foundSprite = target
                                lastSpritesHit.push(target)
                                break
                            }
                        }
                    }
                }

                if (foundWall || foundSprite != null) {
                    break
                }
            }
        }
    }


    //% block="tile walls hit"
    //% blockId=wallcheck_tiles_hit
    export function tilesHit(): Image[] {
        return lastTilesHit
    }

    //% block="sprites hit"
    //% blockId=wallcheck_sprites_hit
    export function spritesHit(): Sprite[] {
        return lastSpritesHit
    }
  // --------------------------------------------------
    // INDOORS DETECTION
    // --------------------------------------------------

    /**
     * Returns true if enough rays around a sprite
     * are blocked by tile walls or selected wall sprites.
     */

    //% block="sprite $sprite indoors walls are always counted sprite kind $wallKind with threshold $threshold percent"
    //% blockId=wallcheck_is_indoors
    //% inlineInputMode=inline
    //% wallKind.shadow=spritekind
    //% threshold.min=0 threshold.max=100
    //% threshold.defl=75
    export function isIndoors(
        sprite: Sprite,
        wallKind: number,
        threshold: number
    ): boolean {

        const rayCount = 24
        const maxLength = 100
        const stepSize = 2

        threshold = Math.max(0, Math.min(100, threshold))

        const wallSprites = sprites.allOfKind(wallKind)

        let blockedRays = 0

        for (let ray = 0; ray < rayCount; ray++) {

            const angle = ray * (360 / rayCount)
            const radians = angle * Math.PI / 180

            const dirX = Math.cos(radians)
            const dirY = Math.sin(radians)

            const perpendicularX = -dirY
            const perpendicularY = dirX

            const halfWidth = rayWidth / 2

            let blocked = false

            for (
                let distance = stepSize;
                distance <= maxLength;
                distance += stepSize
            ) {

                const centerX = sprite.x + dirX * distance
                const centerY = sprite.y + dirY * distance

                for (let side = -1; side <= 1; side++) {

                    const offset = side * halfWidth

                    const checkX =
                        centerX + perpendicularX * offset

                    const checkY =
                        centerY + perpendicularY * offset

                    // Check tile walls first.
                    const column = Math.floor(checkX / 16)
                    const row = Math.floor(checkY / 16)

                    const location =
                        tiles.getTileLocation(column, row)

                    if (tiles.tileAtLocationIsWall(location)) {
                        blocked = true
                        break
                    }

                    // Check sprites of the selected wall kind.
                    for (const wall of wallSprites) {

                        if (wall == sprite) {
                            continue
                        }

                        const halfW = wall.width / 2
                        const halfH = wall.height / 2

                        if (
                            checkX >= wall.x - halfW &&
                            checkX <= wall.x + halfW &&
                            checkY >= wall.y - halfH &&
                            checkY <= wall.y + halfH
                        ) {
                            blocked = true
                            break
                        }
                    }

                    if (blocked) {
                        break
                    }
                }

                if (blocked) {
                    break
                }
            }

            if (blocked) {
                blockedRays++
            }
        }

        const blockedPercentage =
            blockedRays / rayCount * 100

        return blockedPercentage >= threshold
    }
}
}
}
}}}}}}}
