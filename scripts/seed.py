"""Rebuild the fictional guest list, venue and downloadable CSV deterministically."""
import csv
import json
from pathlib import Path
from random import Random

ROOT = Path(__file__).resolve().parents[1]
NAMES = """Genda Gulab Chameli Mogra Champa Kesar Juhi Parijat Bela Palash Kamal
Rajnigandha Nargis Amaltas Madhavi Chandni Ketaki Kadamb Kaner Sona Kumud Kusum
Malti Madhu Neelam Tulsi Dhruv Tara Zinnia Harshringar Raatrani Jasmin Aparajita
Kachnar Ashok Monsoon Basant Suraj Lily Shefali""".split()
SURNAMES = """Rao Sethi Kapoor Dutta Iyer Shah Bansal Reddy Nair Verma Gupta Desai
Bhatia Banerjee Naidu Malhotra Gill Parekh Bose Kulkarni Sharma Khanna Arora Patel
Jain Ghosh Chauhan Pillai Kohli Ahmed Joshi Menon Aggarwal Yadav Nanda Das Prasad
Sinha Chopra Mukherjee Anand Bhatt Sachdeva Mishra Walia Suri Mudaliar Singhal
Viswanathan Chatterjee Bedi Kumar Grover Kashyap Vyas Menon Jha Shukla Agarwal
Thakur Bajaj Narayan Bakshi Rathore Chawla Prakash Oberoi Swamy Dey Garg Mathur
Saxena Chopra Ahuja Dev Chandra Jaiswal Shetty Saha Lal Tiwari""".split()
FIRST = """Aditi Asha Arjun Abhay Sahil Rhea Ayaan Aryan Arun Diya Anu Bala Imran Ishaan
Ira Zoya Tara Ira Kavya Saira Abir Nikhil Neha Sameer Lavanya Jay Anjali Anika Yash
Deepak Riya Krish Kiran Anil Shalini Sheila Pranav Ananya Sanjeev Ishita Ram Radha
Anish Rahul Akash Tanvi Rohan Sunil Gauri Shanti Sahil Amar Anjali Aditya Sumit Vishal
Jaya Ritika Pooja Veena Shilpa Manish Kabir Shreya Roshni Bhavna Naina Vidya Dhruv
Pari Dev Sana Priti Kunal Mira Rekha Sudha Prakash Rohit Rakesh Nitin Sarla Aman""".split()


def wedding():
    rng = Random(20261220)
    tables, guests, pairs = [], [], []
    names = set()
    # The input follows the invitation register, in family groups. No seat assignments.
    for i, name in enumerate(NAMES):
        tables.append(dict(id=f"T{i+1:02}", name=name, capacity=10,
                           accessible=[3, 2, 2, 2, 2, 1][i] if i < 6 else 0,
                           zone="Heated" if i < 16 else "Sheltered" if i < 30 else "By the door"))
    for i in range(40):
        sizes = [(6, 1), (5, 4)][i] if i < 2 else rng.choice([(4, 6), (5, 5), (6, 4)])
        for j, size in enumerate(sizes):
            k = 2*i + j
            side = "bride" if (i < 2 and k in (1, 2)) or (i >= 2 and i % 2 == 0) else "groom"
            surname = SURNAMES[k]
            for n in range(size):
                full = rng.choice(FIRST) + " " + surname
                while full in names:
                    full = rng.choice(FIRST) + " " + surname
                if k == 0:
                    full = ["Leela", "Mohan", "Preeti", "Naveen", "Ravi", "Devika"][n] + " Rao"
                if k == 1:
                    full = "Vijay Sethi"
                names.add(full)
                guests.append(dict(id=f"g{len(guests)+1:03}", name=full, family=f"{surname}-{k+1}",
                                   side=side, wheelchair=n == 0 and k in (0,2,3,4,5,6,7,8,9,10),
                                   elder=i < 16 and (n == 0 or (n == 1 and k % 3 != 0))))
    # Balance the two wedding parties, including a mixed household.
    guests[0]["side"] = guests[1]["side"] = "bride"
    for index in range(0, 370, 13):
        pairs.append([guests[index]["id"], guests[index+rng.randint(11, 24)]["id"]])
    for name, elder, wheelchair in [("Nirmala Mehta", True, True), ("Alok Mehta", True, False),
                                    ("Simran Mehta", False, False), ("Veer Mehta", False, False)]:
        guests.append(dict(id=f"g{len(guests)+1:03}", name=name, family="Mehta", side="groom",
                           elder=elder, wheelchair=wheelchair, late=True))
    pairs.append(["g007", "g397"])
    return dict(tables=tables, guests=guests, never_together=pairs)


if __name__ == "__main__":
    data = wedding()
    (ROOT / "backend/data/wedding-400.json").write_text(json.dumps(data, indent=2) + "\n")
    sample = ROOT / "frontend/public/wedding-400.csv"
    sample.parent.mkdir(exist_ok=True)
    with sample.open("w", newline="") as out:
        w = csv.writer(out, lineterminator="\n")
        w.writerow("id name family side elder wheelchair rsvp never_together".split())
        for g in data["guests"]:
            w.writerow([g["id"], g["name"], g["family"], g["side"], int(g["elder"]),
                        int(g["wheelchair"]), "late" if g.get("late") else "confirmed",
                        "|".join(b for a, b in data["never_together"] if a == g["id"])])
