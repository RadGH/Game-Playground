// A lamp post right in front of the camera is hidden (it was a bar across the picture); posts off the line of sight stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nearPost } from '../js/render/sightline.js';
const post = { x: 0, z: 20 };
test('a post on the line of sight, near the camera, is hidden', () => assert.equal(nearPost([0, 5, 30], { x: 0, y: 10, z: 0 }, post), true));
test('a post beside the line of sight stays', () => assert.equal(nearPost([6, 5, 30], { x: 6, y: 10, z: 0 }, post), false));
test('a post far from the camera stays, even on the line', () => assert.equal(nearPost([0, 5, 80], { x: 0, y: 10, z: 0 }, post), false));
test('a line of sight that passes above the post leaves it', () => assert.equal(nearPost([0, 40, 30], { x: 0, y: 40, z: 0 }, post), false));
test('a post behind the camera stays', () => assert.equal(nearPost([0, 5, 10], { x: 0, y: 10, z: 0 }, post), false));
test('a camera standing beside a post hides it', () => assert.equal(nearPost([1, 3, 20.5], { x: 40, y: 10, z: 0 }, post), true));
