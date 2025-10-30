
"use client";

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { db } from "@/lib/firebase";
import { doc, getDoc, setDoc, deleteDoc, writeBatch, addDoc, collection, serverTimestamp } from "firebase/firestore";
import { Loader2, UserX } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

type ConnectionStatus = "not_connected" | "pending_sent" | "pending_received" | "connected";

export function ConnectButton({ targetUserId }: { targetUserId: string }) {
  const { user } = useAuth();
  const [status, setStatus] = useState<ConnectionStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  const checkConnectionStatus = useCallback(async () => {
    if (!user) {
        setLoading(false);
        return;
    };
    try {
      const userConnectionDoc = doc(db, 'users', user.uid, 'connections', targetUserId);
      const docSnap = await getDoc(userConnectionDoc);

      if (docSnap.exists()) {
        const data = docSnap.data();
        setStatus(data.status as ConnectionStatus);
      } else {
        // To check for pending_received, we must check the other user's doc
        const targetConnectionDoc = doc(db, 'users', targetUserId, 'connections', user.uid);
        const targetDocSnap = await getDoc(targetConnectionDoc);
        if (targetDocSnap.exists() && targetDocSnap.data().status === 'pending_received') {
            setStatus('pending_received');
        } else if (targetDocSnap.exists() && targetDocSnap.data().status === 'pending_sent') {
            setStatus('pending_received');
        }
        else {
            setStatus("not_connected");
        }
      }
    } catch (error) {
      console.error("Error checking connection status:", error);
      toast({ title: "Error", description: "Could not check connection status.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [user, targetUserId, toast]);

  useEffect(() => {
    checkConnectionStatus();
  }, [checkConnectionStatus]);

  const handleConnect = async () => {
    if (!user) return;
    setLoading(true);
    try {
        const userConnectionRef = doc(db, 'users', user.uid, 'connections', targetUserId);
        const targetConnectionRef = doc(db, 'users', targetUserId, 'connections', user.uid);
        const notificationRef = collection(db, 'notifications');
        
        const batch = writeBatch(db);

        batch.set(userConnectionRef, { status: 'pending_sent' });
        batch.set(targetConnectionRef, { status: 'pending_received' });

        // Create notification
        batch.set(doc(notificationRef), {
            recipientId: targetUserId,
            senderId: user.uid,
            type: 'connection_request',
            entityId: user.uid,
            entityType: 'user',
            createdAt: serverTimestamp(),
            read: false,
        });

        await batch.commit();

        setStatus('pending_sent');
        toast({ title: "Connection request sent!" });
    } catch (error) {
        console.error("Error sending connection request:", error);
        toast({ title: "Error", description: "Could not send request.", variant: "destructive" });
    } finally {
        setLoading(false);
    }
  };

  const handleCancelRequest = async () => {
    if (!user) return;
    setLoading(true);
    try {
        const userConnectionRef = doc(db, 'users', user.uid, 'connections', targetUserId);
        const targetConnectionRef = doc(db, 'users', targetUserId, 'connections', user.uid);
        
        await writeBatch(db)
          .delete(userConnectionRef)
          .delete(targetConnectionRef)
          .commit();
        
        setStatus('not_connected');
        toast({ title: "Connection request canceled." });
    } catch (error) {
        console.error("Error canceling request:", error);
        toast({ title: "Error", description: "Could not cancel request.", variant: "destructive" });
    } finally {
        setLoading(false);
    }
  };
  
  const handleDisconnect = async () => {
    if (!user) return;
    setLoading(true);
    try {
        const userConnectionRef = doc(db, 'users', user.uid, 'connections', targetUserId);
        const targetConnectionRef = doc(db, 'users', targetUserId, 'connections', user.uid);
        
        await writeBatch(db)
          .delete(userConnectionRef)
          .delete(targetConnectionRef)
          .commit();
          
        setStatus('not_connected');
        toast({ title: "Disconnected." });
    } catch (error) {
        console.error("Error disconnecting:", error);
        toast({ title: "Error", description: "Could not disconnect.", variant: "destructive" });
    } finally {
        setLoading(false);
    }
  };
  
  const handleAccept = async () => {
      if (!user) return;
      setLoading(true);
      try {
        const userConnectionRef = doc(db, 'users', user.uid, 'connections', targetUserId);
        const targetConnectionRef = doc(db, 'users', targetUserId, 'connections', user.uid);
        
        await writeBatch(db)
          .set(userConnectionRef, { status: 'connected' })
          .set(targetConnectionRef, { status: 'connected' })
          .commit();

        setStatus('connected');
        toast({ title: "Connection accepted!" });
      } catch (error) {
          console.error("Error accepting connection:", error);
          toast({ title: "Error", description: "Could not accept connection.", variant: "destructive" });
      } finally {
          setLoading(false);
      }
  };

  const handleDecline = async () => {
      if (!user) return;
      setLoading(true);
      try {
        const userConnectionRef = doc(db, 'users', user.uid, 'connections', targetUserId);
        const targetConnectionRef = doc(db, 'users', targetUserId, 'connections', user.uid);
        
        await writeBatch(db)
            .delete(userConnectionRef)
            .delete(targetConnectionRef)
            .commit();
            
        setStatus('not_connected');
        toast({ title: "Connection declined." });
      } catch (error) {
          console.error("Error declining connection:", error);
          toast({ title: "Error", description: "Could not decline connection.", variant: "destructive" });
      } finally {
          setLoading(false);
      }
  }


  if (loading) {
    return <Button disabled className="w-full"><Loader2 className="animate-spin h-4 w-4 mr-2" />Loading...</Button>
  }
  
  if (status === 'connected') {
    return (
        <div className="w-full flex items-center gap-2">
            <Button variant="secondary" className="flex-1">Connected</Button>
            <Button variant="outline" size="icon" onClick={handleDisconnect}>
                <UserX className="h-4 w-4" />
            </Button>
        </div>
    );
  }

  if (status === 'pending_sent') {
    return (
        <div className="w-full flex flex-col gap-2">
            <Button variant="secondary" className="w-full">Connecting</Button>
            <Button variant="outline" size="sm" onClick={handleCancelRequest}>Cancel</Button>
        </div>
    );
  }

  if (status === 'pending_received') {
    return (
        <div className="w-full flex flex-col gap-2">
            <Button className="w-full" onClick={handleAccept}>Accept</Button>
            <Button variant="destructive" size="sm" onClick={handleDecline}>Decline</Button>
        </div>
    );
  }

  return (
    <Button onClick={handleConnect} className="w-full">Connect</Button>
  );
}
