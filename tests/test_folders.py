"""Folder paths on listed files (folder view). Run: python -m unittest discover tests"""
import asyncio
import json
import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import providers.drive as drive  # noqa: E402
from providers.dropbox_provider import _folder_of  # noqa: E402
from providers.people import is_people_manifest, parse_people_manifest  # noqa: E402

FOLDER = drive.FOLDER_MIME


class DriveFolderPaths(unittest.TestCase):
    def test_files_carry_subfolder_path(self):
        tree = {
            "root": [
                {"id": "a", "name": "a.jpg", "mimeType": "image/jpeg"},
                {"id": "alice", "name": "Alice", "mimeType": FOLDER},
                {"id": "txt", "name": "notes.txt", "mimeType": "text/plain"},
            ],
            "alice": [
                {"id": "b", "name": "b.jpg", "mimeType": "image/jpeg"},
                {"id": "cer", "name": "Ceremony", "mimeType": FOLDER},
            ],
            "cer": [{"id": "c", "name": "c.mp4", "mimeType": "video/mp4"}],
        }

        async def fake_children(parent_id):
            return [dict(f) for f in tree[parent_id]]

        with mock.patch.object(drive, "_list_children", fake_children):
            media = asyncio.run(drive._collect_media("root"))
        self.assertEqual({f["id"]: f["folder"] for f in media},
                         {"a": [], "b": ["Alice"], "c": ["Alice", "Ceremony"]})

    def test_people_manifest_is_not_media_and_loads_people(self):
        tree = {
            "root": [
                {"id": "a", "name": "a.jpg", "mimeType": "image/jpeg"},
                {"id": "manifest", "name": "_people.json", "mimeType": "application/json"},
            ],
        }
        doc = {"version": 1, "people": [
            {"name": "Alice", "photos": ["a.jpg"], "cover": {"file": "a.jpg", "x": 0.1, "y": 0.2, "w": 0.3, "h": 0.4}},
            {"name": None, "photos": ["a.jpg"], "cover": {"file": "a.jpg", "x": 0.1, "y": 0.2, "w": 0.3, "h": 0.4}},
        ]}

        async def fake_children(parent_id):
            return [dict(f) for f in tree[parent_id]]

        async def fake_get(path, params):
            return {"name": "People Gallery"}

        async def fake_manifest(file_id):
            self.assertEqual(file_id, "manifest")
            return parse_people_manifest(json.dumps(doc))

        with mock.patch.object(drive, "_list_children", fake_children), \
                mock.patch.object(drive, "_drive_get", fake_get), \
                mock.patch.object(drive, "_fetch_people_manifest", fake_manifest):
            result = asyncio.run(drive.list_gallery("root"))
        self.assertEqual([f["name"] for f in result["files"]], ["a.jpg"])
        self.assertEqual(len(result["people"]), 2)
        self.assertEqual(result["people"][0]["name"], "Alice")
        self.assertIsNone(result["people"][1]["name"])


class PeopleManifest(unittest.TestCase):
    def test_parse_sanitises_like_the_worker(self):
        doc = {"version": 1, "people": [
            {"name": "  Alice  ", "photos": ["a.jpg", "a.jpg", "../evil.jpg"], "cover": {"file": "a.jpg", "x": -1, "y": 0.2, "w": 0.5, "h": 0.5}},
            {"name": None, "photos": []},
        ]}
        people = parse_people_manifest(json.dumps(doc))
        self.assertEqual(len(people), 1)
        self.assertEqual(people[0]["name"], "Alice")
        self.assertEqual(people[0]["photos"], ["a.jpg"])
        self.assertEqual(people[0]["cover"], {"file": "a.jpg", "x": 0.0, "y": 0.2, "w": 0.5, "h": 0.5})
        self.assertEqual(parse_people_manifest("nope"), [])
        self.assertTrue(is_people_manifest("_PEOPLE.json"))
        self.assertFalse(is_people_manifest("people.json"))


class DropboxFolderPaths(unittest.TestCase):
    def test_folder_of(self):
        self.assertEqual(_folder_of({"path_display": "/a.jpg"}), [])
        self.assertEqual(_folder_of({"path_display": "/Alice/Ceremony/c.jpg", "path_lower": "/alice/ceremony/c.jpg"}),
                         ["Alice", "Ceremony"])
        self.assertEqual(_folder_of({"path_lower": "/alice/b.jpg"}), ["alice"])
        self.assertEqual(_folder_of({}), [])


if __name__ == "__main__":
    unittest.main()
