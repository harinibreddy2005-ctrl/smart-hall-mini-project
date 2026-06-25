"""
YOLOv8 people detection for seminar hall video.

Requirements:
- ultralytics
- opencv-python

Usage:
    python yolo_people_detection.py
Press 'q' to quit the video window.
"""

import cv2
from ultralytics import YOLO


def main() -> None:
    # Load YOLOv8 nano model.
    model = YOLO("yolov8n.pt")

    # Open input video.
    video_path = "hall.mp4"
    cap = cv2.VideoCapture(video_path)

    if not cap.isOpened():
        print(f"Error: Could not open video file '{video_path}'.")
        return

    while True:
        ret, frame = cap.read()
        if not ret:
            print("End of video or failed to read frame.")
            break

        # Run inference on current frame.
        results = model(frame, verbose=False)
        boxes = results[0].boxes

        person_count = 0

        # Draw boxes only for class 0 (person).
        for box in boxes:
            cls_id = int(box.cls[0].item())
            if cls_id != 0:
                continue

            person_count += 1
            x1, y1, x2, y2 = map(int, box.xyxy[0].tolist())
            conf = float(box.conf[0].item())

            cv2.rectangle(frame, (x1, y1), (x2, y2), (0, 255, 0), 2)
            cv2.putText(
                frame,
                f"Person {conf:.2f}",
                (x1, max(25, y1 - 8)),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.6,
                (0, 255, 0),
                2,
            )

        # Show people count at top-left.
        cv2.putText(
            frame,
            f"People Count: {person_count}",
            (15, 35),
            cv2.FONT_HERSHEY_SIMPLEX,
            1.0,
            (0, 0, 255),
            3,
        )

        cv2.imshow("YOLOv8 People Detection - Smart Hall", frame)

        # Press q to quit.
        if cv2.waitKey(1) & 0xFF == ord("q"):
            break

    cap.release()
    cv2.destroyAllWindows()


if __name__ == "__main__":
    main()

