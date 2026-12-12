/**
 * WallCheck 2.0
 * Line-of-sight and fan-shaped raycasting for MakeCode Arcade.
 */

//% weight=100 color=#440055 icon="\uf0c1"
namespace WallCheck {

    // --------------------------------------------------
    // SETTINGS
    // --------------------------------------------------

    let rayWidth = 4

    /**
     * Sets the global width of all rays, in pixels.
     */
    //% block="set ray width to $width pixels"
    //% blockId=wallcheck_set_ray_width
    //% width.min=0 width.max=64 width.defl=4
    export function setRayWidth(width: number): void {
        rayWidth = Math.max(0, width)
    }

    // --------------------------------------------------
    // LINE OF SIGHT
    // --------------------------------------------------

    /**
     * Returns true if a wall blocks the line between two sprites.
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
    // VISIBILITY EVENT
    // --------------------------------------------------

    /**
     * Runs code whenever sprites of these kinds have clear sight.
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
    // FAN RAYCASTING
    // --------------------------------------------------

    let lastTilesHit: Image[] = []
    let lastSpritesHit: Sprite[] = []

    /**
     * Casts multiple rays and stores their first hits.
     * Each ray stops at its first wall or target sprite.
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

        // Clear the previous results.
        lastTilesHit = []
        lastSpritesHit = []

        // Validate the inputs.
        rayCount = Math.max(1, Math.floor(rayCount))
        minLength = Math.max(0, minLength)
        maxLength = Math.max(minLength, maxLength)

        const targets = sprites.allOfKind(targetKind)

        // Cast each ray.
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

            // Move outward along the ray.
            for (let step = 1; step <= steps; step++) {

                const distance = Math.min(
                    step * stepSize,
                    maxLength
                )

                if (distance < minLength) {
                    continue
                }

                const centerX = startX + dirX * distance
                const centerY = startY + dirY * distance

                // Check left, center, and right.
                for (let side = -1; side <= 1; side++) {

                    const offset = side * halfWidth

                    const checkX =
                        centerX + perpendicularX * offset

                    const checkY =
                        centerY + perpendicularY * offset

                    const column = Math.floor(checkX / 16)
                    const row = Math.floor(checkY / 16)

                    const location =
                        tiles.getTileLocation(column, row)

                    // Check for a wall first.
                    if (tiles.tileAtLocationIsWall(location)) {

                        lastTilesHit.push(
                            tiles.tileImageAtLocation(location)
                        )

                        foundWall = true
                        break
                    }

                    // Check for a target sprite.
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

                    // Stop checking the sides after a hit.
                    if (foundWall || foundSprite != null) {
                        break
                    }
                }

                // Stop this ray after its first hit.
                if (foundWall || foundSprite != null) {
                    break
                }
            }
        }
    }

    // --------------------------------------------------
    // HIT REPORTERS
    // --------------------------------------------------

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
     * Returns true if enough surrounding rays are blocked
     * by tile walls or sprites of the selected kind.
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

        // Cast 24 rays around the sprite.
        for (let ray = 0; ray < rayCount; ray++) {

            const angle = ray * (360 / rayCount)
            const radians = angle * Math.PI / 180

            const dirX = Math.cos(radians)
            const dirY = Math.sin(radians)

            const perpendicularX = -dirY
            const perpendicularY = dirX

            const halfWidth = rayWidth / 2
            let blocked = false

            // Move outward along this ray.
            for (
                let distance = stepSize;
                distance <= maxLength;
                distance += stepSize
            ) {

                const centerX = sprite.x + dirX * distance
                const centerY = sprite.y + dirY * distance

                // Check left, center, and right.
                for (let side = -1; side <= 1; side++) {

                    const offset = side * halfWidth

                    const checkX =
                        centerX + perpendicularX * offset

                    const checkY =
                        centerY + perpendicularY * offset

                    const column = Math.floor(checkX / 16)
                    const row = Math.floor(checkY / 16)

                    const location =
                        tiles.getTileLocation(column, row)

                    // Tile walls always count.
                    if (tiles.tileAtLocationIsWall(location)) {
                        blocked = true
                        break
                    }

                    // Check selected wall sprites.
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
